const status = document.querySelector("[data-loader-status]");

async function loadImages() {
  const names = await fetch("./assets/used-images.json").then((response) => {
    if (!response.ok) throw new Error(`圖片清單載入失敗 (${response.status})`);
    return response.json();
  });
  const assets = {};
  let done = 0;
  await Promise.all(names.map(async (name) => {
    const response = await fetch(`./assets/images/${name}.b64`);
    if (!response.ok) throw new Error(`${name} 載入失敗 (${response.status})`);
    const base64 = (await response.text()).trim();
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    assets[name] = URL.createObjectURL(new Blob([bytes], { type: "image/webp" }));
    done += 1;
    if (status) status.textContent = `載入工房圖片中… ${done}/${names.length}`;
  }));
  window.__QUEEN_WORKSHOP_ASSETS__ = assets;
}

try {
  await loadImages();
  await import("./game.js");
} catch (error) {
  console.error(error);
  if (status) {
    status.textContent = "載入失敗，請重新整理頁面再試。";
  }
}
