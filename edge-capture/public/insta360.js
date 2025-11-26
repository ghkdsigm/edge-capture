// front/public/insta360.js
// 코드 주석에 이모티콘은 사용하지 마세요.

function $(id) {
    return document.getElementById(id);
  }
  
  const BACKEND_BASE =
    (document.body.dataset.backend
      ? document.body.dataset.backend.replace(/\/$/, "")
      : "") || window.location.origin;
  
  console.log("[insta360] BACKEND_BASE =", BACKEND_BASE);
  
  let busy = false;
  let instaPanorama = null;
  
  function setBusy(v) {
    busy = v;
    const btn = $("insta360-capture");
    if (btn) {
      btn.disabled = v;
    }
  }
  
  function setStatus(msg) {
    const el = $("status");
    if (el) el.textContent = msg;
  }
  
  function setResponse(data) {
    const el = $("response");
    if (!el) return;
    if (typeof data === "string") {
      el.textContent = data;
    } else {
      el.textContent = JSON.stringify(data, null, 2);
    }
  }
  
  function addHistory(level, tag, msg) {
    const ul = $("history");
    if (!ul) return;
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.className = "tag";
    span.textContent = tag;
    li.appendChild(span);
    const text = document.createTextNode(msg);
    li.appendChild(text);
    ul.insertBefore(li, ul.firstChild);
  }
  
  function disposeInstaPanorama() {
    if (instaPanorama && typeof instaPanorama.dispose === "function") {
      try {
        instaPanorama.dispose();
      } catch (err) {
        console.warn("[insta360] dispose error", err);
      }
    }
    instaPanorama = null;
  }
  
  function initThreePanorama(container, imageUrl) {
    if (typeof THREE === "undefined") {
      const img = document.createElement("img");
      img.src = imageUrl;
      img.alt = "360 panorama";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";
      container.appendChild(img);
      return;
    }
  
    const width = container.clientWidth || container.offsetWidth || 960;
    const height = container.clientHeight || container.offsetHeight || 540;
  
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.set(0, 0, 0.1);
  
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);
  
    const geometry = new THREE.SphereGeometry(50, 64, 64);
    geometry.scale(-1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
  
    const loader = new THREE.TextureLoader();
    loader.load(
      imageUrl,
      function onLoad(tex) {
        material.map = tex;
        material.needsUpdate = true;
      },
      undefined,
      function onError(err) {
        console.error("[insta360] texture load error", err);
      }
    );
  
    let controls = null;
    if (typeof THREE.OrbitControls === "function") {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableZoom = false;
      controls.enablePan = false;
      controls.rotateSpeed = 0.3;
    }
  
    let stopped = false;
  
    function onResize() {
      if (!container || !renderer) return;
      const w = container.clientWidth || container.offsetWidth || width;
      const h = container.clientHeight || container.offsetHeight || height;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  
    window.addEventListener("resize", onResize);
  
    function animate() {
      if (stopped) return;
      requestAnimationFrame(animate);
      if (controls && typeof controls.update === "function") {
        controls.update();
      }
      renderer.render(scene, camera);
    }
    animate();
  
    instaPanorama = {
      dispose() {
        stopped = true;
        window.removeEventListener("resize", onResize);
        try {
          geometry.dispose();
        } catch (e) {}
        try {
          if (material.map) {
            material.map.dispose();
          }
          material.dispose();
        } catch (e) {}
        try {
          if (renderer && renderer.domElement && renderer.domElement.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement);
          }
        } catch (e) {}
      },
    };
  }
  
  function showViewer(url) {
    console.log("[insta360] showViewer", url);
    const wrap = $("preview");
    if (!wrap) return;
    if (!url) return;
  
    disposeInstaPanorama();
    wrap.innerHTML = "";
  
    const lower = String(url).toLowerCase();
    const isImage =
      lower.endsWith(".jpg") ||
      lower.endsWith(".jpeg") ||
      lower.endsWith(".png") ||
      lower.endsWith(".webp");
  
    if (isImage) {
      initThreePanorama(wrap, url);
      return;
    }
  
    const iframe = document.createElement("iframe");
    iframe.setAttribute("title", "Panorama Viewer");
    iframe.style.width = "100%";
    iframe.style.height = "100%";
    iframe.style.border = "0";
    iframe.src = url;
    wrap.appendChild(iframe);
  }
  
  async function handleInsta360Capture() {
    if (busy) return;
  
    const carCodeInput = $("car_code");
    const carCode = carCodeInput && carCodeInput.value ? carCodeInput.value.trim() : "";
  
    setBusy(true);
    setStatus("Insta360 촬영 요청 중...");
    addHistory("info", "REQUEST", "Insta360 촬영 요청");
  
    try {
      const res = await fetch(`${BACKEND_BASE}/insta360/capture`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ car_code: carCode || null }),
      });
  
      const text = await res.text();
      let j = {};
      try {
        j = JSON.parse(text);
      } catch (e) {
        j = {};
      }
  
      if (!res.ok || !j.ok) {
        const msg = j.error || `insta360 capture failed (${res.status})`;
        throw new Error(msg);
      }
  
      setStatus("촬영 완료. 이미지 로딩 중...");
      setResponse(j);
  
      let url = j.url || "";
      if (!url) {
        throw new Error("응답에 url 필드가 없습니다.");
      }
  
      if (!/^https?:\/\//i.test(url)) {
        url = `${BACKEND_BASE}${url}`;
      }
  
      addHistory("info", "SUCCESS", `이미지 캡처 완료: ${url}`);
      showViewer(url);
      setStatus("완료. 드래그하여 360 뷰를 확인할 수 있습니다.");
    } catch (err) {
      console.error("[insta360] capture error", err);
      const msg = err && err.message ? err.message : String(err);
      setStatus(`오류: ${msg}`);
      setResponse(msg);
      addHistory("error", "ERROR", msg);
      alert(`Insta360 촬영 실패\n${msg}`);
    } finally {
      setBusy(false);
    }
  }
  
  function bindActions() {
    const btn = $("insta360-capture");
    if (btn) {
      btn.addEventListener("click", handleInsta360Capture);
    }
  }
  
  document.addEventListener("DOMContentLoaded", function () {
    setStatus("대기 중");
    setResponse("");
    addHistory("info", "INIT", `BACKEND_BASE = ${BACKEND_BASE}`);
    bindActions();
  });
  