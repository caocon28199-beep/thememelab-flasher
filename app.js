let allFirmwares = [];
let activeFilter = "all";
let customManifestUrl = null;
let customBinUrl = null;

function initWebSerialCheck() {
  const badge = document.getElementById("serial-badge");
  const warn = document.getElementById("browser-warning");
  const hasSerial = "serial" in navigator;

  if (hasSerial) {
    badge.textContent = "● WebSerial Sẵn Sàng";
    badge.classList.add("ok");
  } else {
    badge.textContent = "● Cần mở bằng Chrome / Edge";
    badge.classList.add("warn");
    warn.classList.remove("hidden");
  }
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openLightbox(src) {
  const lb = document.getElementById("lightbox");
  const img = document.getElementById("lightbox-img");
  img.src = src;
  lb.classList.remove("hidden");
}

function closeLightbox() {
  document.getElementById("lightbox").classList.add("hidden");
}

window.openLightbox = openLightbox;
window.closeLightbox = closeLightbox;

function renderCatalog() {
  const grid = document.getElementById("firmware-grid");
  const query = (document.getElementById("search-input").value || "").trim().toLowerCase();

  const filtered = allFirmwares.filter((fw) => {
    const matchTab =
      activeFilter === "all" ||
      fw.category === activeFilter ||
      fw.chip === activeFilter;
    if (!matchTab) return false;
    if (!query) return true;
    const hay = `${fw.name} ${fw.chip} ${fw.board} ${fw.description} ${(fw.tags || []).join(" ")}`.toLowerCase();
    return hay.includes(query);
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="loading-box">Không tìm thấy firmware phù hợp với từ khóa.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((fw) => {
      const tagsHtml = (fw.tags || [])
        .map((t) => `<span class="fw-tag">${escapeHtml(t)}</span>`)
        .join("");

      const wiringHtml = (fw.wiring || [])
        .map((w) => `<li>${escapeHtml(w)}</li>`)
        .join("");

      const ctrlHtml = (fw.controls || [])
        .map((c) => `<li>${escapeHtml(c)}</li>`)
        .join("");

      const previewHtml = fw.preview
        ? `
          <div class="fw-preview-wrap" onclick="openLightbox('${escapeHtml(fw.preview)}')">
            <img class="fw-preview" src="${escapeHtml(fw.preview)}" alt="${escapeHtml(fw.name)}" loading="lazy" />
            ${fw.badge ? `<span class="fw-badge">${escapeHtml(fw.badge)}</span>` : ""}
            <span class="fw-chip-badge">${escapeHtml(fw.chip)}</span>
          </div>`
        : "";

      return `
        <article class="fw-card">
          ${previewHtml}
          <div class="fw-body">
            <div class="fw-title-row">
              <h2 class="fw-title">${escapeHtml(fw.name)}</h2>
              <span class="fw-ver">${escapeHtml(fw.version)}</span>
            </div>
            <div class="fw-meta">${escapeHtml(fw.board)}</div>
            <p class="fw-desc">${escapeHtml(fw.description)}</p>
            <div class="fw-tags">${tagsHtml}</div>

            ${
              wiringHtml || ctrlHtml
                ? `<details class="fw-details">
                    <summary>Xem sơ đồ nối dây & phím tắt</summary>
                    <div class="fw-details-body">
                      ${wiringHtml ? `<h4>Sơ đồ nối dây</h4><ul>${wiringHtml}</ul>` : ""}
                      ${ctrlHtml ? `<h4>Phím tắt sử dụng</h4><ul>${ctrlHtml}</ul>` : ""}
                    </div>
                  </details>`
                : ""
            }

            <div class="fw-actions">
              <div class="fw-size">${escapeHtml(fw.sizeLabel || "")} ${fw.updatedAt ? "• " + escapeHtml(fw.updatedAt) : ""}</div>
              <esp-web-install-button manifest="${escapeHtml(fw.manifest)}">
                <button slot="activate" class="btn-flash">⚡ Nạp Firmware Ngay</button>
                <span slot="unsupported" class="fw-size">Cần mở bằng Chrome / Edge</span>
                <span slot="not-allowed" class="fw-size">Cần chạy trên HTTPS</span>
              </esp-web-install-button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

async function loadCatalog() {
  try {
    const res = await fetch("firmwares/catalog.json?v=" + Date.now());
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (data.subtitle) {
      document.getElementById("site-subtitle").textContent = data.subtitle;
    }
    if (data.updatedAt) {
      document.getElementById("catalog-updated").textContent = "Cập nhật: " + data.updatedAt;
    }
    allFirmwares = Array.isArray(data.firmwares) ? data.firmwares : [];
    renderCatalog();
  } catch (err) {
    document.getElementById("firmware-grid").innerHTML =
      `<div class="loading-box">Không tải được <code>firmwares/catalog.json</code> (${escapeHtml(err.message)}). Hãy mở qua GitHub Pages hoặc chạy <b>Xem_Thu_Web_Offline.bat</b>!</div>`;
  }
}

function initTabsAndSearch() {
  const tabs = document.querySelectorAll(".tab-btn");
  const catSec = document.getElementById("catalog-section");
  const cusSec = document.getElementById("custom-section");

  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabs.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeFilter = btn.dataset.filter;

      if (activeFilter === "custom") {
        catSec.classList.add("hidden");
        cusSec.classList.remove("hidden");
      } else {
        cusSec.classList.add("hidden");
        catSec.classList.remove("hidden");
        renderCatalog();
      }
    });
  });

  document.getElementById("search-input").addEventListener("input", () => {
    if (activeFilter !== "custom") renderCatalog();
  });
}

function rebuildCustomManifest() {
  const fileInput = document.getElementById("custom-file");
  const chip = document.getElementById("custom-chip").value;
  const offset = parseInt(document.getElementById("custom-offset").value, 10) || 0;
  const infoBox = document.getElementById("custom-file-info");
  const holder = document.getElementById("custom-flash-holder");

  if (customManifestUrl) { URL.revokeObjectURL(customManifestUrl); customManifestUrl = null; }
  if (customBinUrl) { URL.revokeObjectURL(customBinUrl); customBinUrl = null; }

  const file = fileInput.files && fileInput.files[0];
  if (!file) {
    infoBox.classList.add("hidden");
    holder.innerHTML = `<button class="btn-flash disabled" disabled>Chọn file .bin để bắt đầu nạp</button>`;
    return;
  }

  customBinUrl = URL.createObjectURL(file);
  const manifestObj = {
    name: file.name,
    version: "Local Build",
    new_install_prompt_erase: offset === 0,
    builds: [
      {
        chipFamily: chip,
        parts: [{ path: customBinUrl, offset }]
      }
    ]
  };
  const blob = new Blob([JSON.stringify(manifestObj)], { type: "application/json" });
  customManifestUrl = URL.createObjectURL(blob);

  const kb = (file.size / 1024).toFixed(1);
  infoBox.textContent = `Đã sẵn sàng: ${file.name} (${kb} KB) → Chip ${chip} tại địa chỉ 0x${offset.toString(16).toUpperCase()}`;
  infoBox.classList.remove("hidden");

  holder.innerHTML = `
    <esp-web-install-button manifest="${customManifestUrl}">
      <button slot="activate" class="btn-flash">⚡ Nạp file ${escapeHtml(file.name)} ngay</button>
    </esp-web-install-button>
  `;
}

function initCustomFlasher() {
  document.getElementById("custom-file").addEventListener("change", rebuildCustomManifest);
  document.getElementById("custom-chip").addEventListener("change", rebuildCustomManifest);
  document.getElementById("custom-offset").addEventListener("change", rebuildCustomManifest);
}

initWebSerialCheck();
initTabsAndSearch();
initCustomFlasher();
loadCatalog();
