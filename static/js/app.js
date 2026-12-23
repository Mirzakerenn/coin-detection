/* KOIN.px — Frontend Controller */
(() => {
  "use strict";

  const DEFAULTS = {
    min_area: 300,
    kernel_size: 5,
    blur_size: 5,
    row_band: 50,
  };

  const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/jpg"];
  const ALLOWED_EXT = /\.(jpe?g|png)$/i;
  const MAX_BYTES = 12 * 1024 * 1024;

  const PANEL_ORDER = [
    "original_rgb",
    "preprocessing",
    "otsu",
    "morphology",
    "contours",
    "summary_card",
  ];

  const state = {
    lastFile: null,
    useSample: false,
    sampleName: null,
    samples: [],
    defaultSample: null,
    result: null,
    diagnostics: null,
    sortKey: "id",
    sortDir: "asc",
    searchQuery: "",
    modalIndex: 0,
    isLoading: false,
  };

  const el = {
    // Nav & Drawer
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    navUploadBtn: document.getElementById("navUploadBtn"),
    navPipelineBtn: document.getElementById("navPipelineBtn"),
    navTableBtn: document.getElementById("navTableBtn"),
    toggleSettingsBtn: document.getElementById("toggleSettingsBtn"),
    settingsDrawer: document.getElementById("settingsDrawer"),
    minAreaRange: document.getElementById("minAreaRange"),
    minAreaInput: document.getElementById("minAreaInput"),
    minAreaVal: document.getElementById("minAreaVal"),
    kernelSelect: document.getElementById("kernelSelect"),
    kernelVal: document.getElementById("kernelVal"),
    blurSelect: document.getElementById("blurSelect"),
    blurVal: document.getElementById("blurVal"),
    rowBandRange: document.getElementById("rowBandRange"),
    rowBandInput: document.getElementById("rowBandInput"),
    rowBandVal: document.getElementById("rowBandVal"),
    resetParamsBtn: document.getElementById("resetParamsBtn"),
    rerunParamsBtn: document.getElementById("rerunParamsBtn"),

    // Inputs & Upload Hero
    fileInput: document.getElementById("fileInput"),
    uploadHero: document.getElementById("uploadHero"),
    dropzone: document.getElementById("dropzone"),
    chooseFileBtn: document.getElementById("chooseFileBtn"),
    trySampleBtn: document.getElementById("trySampleBtn"),

    // Active Toolbar
    actionBar: document.getElementById("actionBar"),
    activeFilename: document.getElementById("activeFilename"),
    activeResizeBadge: document.getElementById("activeResizeBadge"),
    activeParamsBadge: document.getElementById("activeParamsBadge"),
    changeImageBtn: document.getElementById("changeImageBtn"),
    trySampleInlineBtn: document.getElementById("trySampleInlineBtn"),
    resetAllBtn: document.getElementById("resetAllBtn"),
    sampleDrawer: document.getElementById("sampleDrawer"),
    closeSampleDrawerBtn: document.getElementById("closeSampleDrawerBtn"),
    sampleCountBadge: document.getElementById("sampleCountBadge"),
    sampleGridDrawer: document.getElementById("sampleGridDrawer"),
    heroSamplesBlock: document.getElementById("heroSamplesBlock"),
    heroSampleCountBadge: document.getElementById("heroSampleCountBadge"),
    sampleGridHero: document.getElementById("sampleGridHero"),

    // Status Banners
    loadingState: document.getElementById("loadingState"),
    errorBanner: document.getElementById("errorBanner"),
    errorTitle: document.getElementById("errorTitle"),
    errorMessage: document.getElementById("errorMessage"),
    errorMeta: document.getElementById("errorMeta"),
    errorOpenParamsBtn: document.getElementById("errorOpenParamsBtn"),
    dismissErrorBtn: document.getElementById("dismissErrorBtn"),

    // Results & Stats
    resultsSection: document.getElementById("resultsSection"),
    pipelineSection: document.getElementById("pipelineSection"),
    tableSection: document.getElementById("tableSection"),
    statTotalCoins: document.getElementById("statTotalCoins"),
    statNoiseMeta: document.getElementById("statNoiseMeta"),
    statAvgArea: document.getElementById("statAvgArea"),
    statAvgCirc: document.getElementById("statAvgCirc"),
    statAvgAspect: document.getElementById("statAvgAspect"),
    statImageSize: document.getElementById("statImageSize"),
    statOrigSize: document.getElementById("statOrigSize"),

    // Pipeline Images & Labels
    imgOriginal: document.getElementById("imgOriginal"),
    imgPreprocessing: document.getElementById("imgPreprocessing"),
    imgOtsu: document.getElementById("imgOtsu"),
    imgMorphology: document.getElementById("imgMorphology"),
    imgContours: document.getElementById("imgContours"),
    panelBlurTag: document.getElementById("panelBlurTag"),
    panelPreprocFoot: document.getElementById("panelPreprocFoot"),
    panelOtsuTag: document.getElementById("panelOtsuTag"),
    panelOtsuFoot: document.getElementById("panelOtsuFoot"),
    panelMorphTag: document.getElementById("panelMorphTag"),
    panelMorphFoot: document.getElementById("panelMorphFoot"),
    panelContourTitle: document.getElementById("panelContourTitle"),
    panelContourCount: document.getElementById("panelContourCount"),
    downloadContourBtn: document.getElementById("downloadContourBtn"),

    // Panel 6 Summary Card
    sumCardSubtitle: document.getElementById("sumCardSubtitle"),
    sumAvgSwatch: document.getElementById("sumAvgSwatch"),
    sumMeanR: document.getElementById("sumMeanR"),
    sumMeanG: document.getElementById("sumMeanG"),
    sumMeanB: document.getElementById("sumMeanB"),
    sumResize: document.getElementById("sumResize"),
    sumTotalCoins: document.getElementById("sumTotalCoins"),
    sumArea: document.getElementById("sumArea"),
    sumPerimeter: document.getElementById("sumPerimeter"),
    sumAspect: document.getElementById("sumAspect"),
    sumCircularity: document.getElementById("sumCircularity"),

    // Table & Export
    tableCountBadge: document.getElementById("tableCountBadge"),
    coinSearchInput: document.getElementById("coinSearchInput"),
    coinTableBody: document.getElementById("coinTableBody"),
    coinTableFoot: document.getElementById("coinTableFoot"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),

    // Modal
    inspectModal: document.getElementById("inspectModal"),
    modalStepBadge: document.getElementById("modalStepBadge"),
    modalTitle: document.getElementById("modalTitle"),
    modalImage: document.getElementById("modalImage"),
    modalSummaryClone: document.getElementById("modalSummaryClone"),
    modalCaption: document.getElementById("modalCaption"),
    modalPrevBtn: document.getElementById("modalPrevBtn"),
    modalNextBtn: document.getElementById("modalNextBtn"),
    modalDownloadBtn: document.getElementById("modalDownloadBtn"),
    modalCloseBtn: document.getElementById("modalCloseBtn"),
  };

  function getParams() {
    const minArea = clampInt(el.minAreaInput.value, 10, 50000, DEFAULTS.min_area);
    const kernelSize = clampInt(el.kernelSelect.value, 1, 21, DEFAULTS.kernel_size);
    const blurSize = clampInt(el.blurSelect.value, 1, 21, DEFAULTS.blur_size);
    const rowBand = clampInt(el.rowBandInput.value, 10, 300, DEFAULTS.row_band);
    return { min_area: minArea, kernel_size: kernelSize, blur_size: blurSize, row_band: rowBand };
  }

  function clampInt(val, min, max, fallback) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function syncParamReadouts() {
    const p = getParams();
    el.minAreaVal.textContent = p.min_area;
    el.kernelVal.textContent = `${p.kernel_size}×${p.kernel_size}`;
    el.blurVal.textContent = `${p.blur_size}×${p.blur_size}`;
    el.rowBandVal.textContent = p.row_band;
  }

  function setDrawerOpen(open) {
    el.settingsDrawer.hidden = !open;
    el.toggleSettingsBtn.setAttribute("aria-expanded", String(open));
  }

  function toggleDrawer() {
    setDrawerOpen(el.settingsDrawer.hidden);
  }

  function resetParams() {
    el.minAreaRange.value = String(DEFAULTS.min_area);
    el.minAreaInput.value = String(DEFAULTS.min_area);
    el.kernelSelect.value = String(DEFAULTS.kernel_size);
    el.blurSelect.value = String(DEFAULTS.blur_size);
    el.rowBandRange.value = String(DEFAULTS.row_band);
    el.rowBandInput.value = String(DEFAULTS.row_band);
    syncParamReadouts();
  }

  function openFilePicker() {
    el.fileInput.value = "";
    el.fileInput.click();
  }

  function validateFile(file) {
    if (!file) return "Please choose an image file.";
    const validExt = ALLOWED_EXT.test(file.name || "");
    const validType = !file.type || ALLOWED_TYPES.includes(file.type.toLowerCase());
    if (!validExt && !validType) {
      return `Unsupported file format (${file.name}). Please upload JPG, JPEG, or PNG.`;
    }
    if (file.size === 0) {
      return "The selected file is empty (0 bytes).";
    }
    if (file.size > MAX_BYTES) {
      return "File is too large. Maximum allowed size is 12 MB.";
    }
    return null;
  }

  function showError(title, message, metaItems = []) {
    el.errorTitle.textContent = title;
    el.errorMessage.textContent = message;
    el.errorMeta.innerHTML = "";
    if (metaItems.length > 0) {
      el.errorMeta.hidden = false;
      metaItems.forEach((txt) => {
        const badge = document.createElement("span");
        badge.className = "px-badge px-badge--cream";
        badge.textContent = txt;
        el.errorMeta.appendChild(badge);
      });
    } else {
      el.errorMeta.hidden = true;
    }
    el.errorBanner.hidden = false;
  }

  function hideError() {
    el.errorBanner.hidden = true;
  }

  function setLoading(loading) {
    state.isLoading = loading;
    el.loadingState.hidden = !loading;
    el.chooseFileBtn.disabled = loading;
    el.trySampleBtn.disabled = loading;
    el.trySampleInlineBtn.disabled = loading;
    el.changeImageBtn.disabled = loading;
    el.rerunParamsBtn.disabled = loading || (!state.lastFile && !state.useSample);
    document.querySelectorAll(".sample-tile").forEach((btn) => {
      btn.disabled = loading;
    });
  }

  function setSampleDrawerOpen(open) {
    if (!el.sampleDrawer) return;
    el.sampleDrawer.hidden = !open;
    el.trySampleInlineBtn.setAttribute("aria-expanded", String(open));
  }

  function updateActiveSampleTiles() {
    document.querySelectorAll(".sample-tile").forEach((btn) => {
      const name = btn.getAttribute("data-sample");
      btn.classList.toggle("is-active", state.useSample && state.sampleName === name);
    });
  }

  function renderSampleGrid(container) {
    if (!container) return;
    container.innerHTML = "";
    state.samples.forEach((sample) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sample-tile";
      btn.setAttribute("data-sample", sample.name);
      btn.title = `Analyze ${sample.name} (${sample.hint})`;
      btn.innerHTML = `
        <img src="${sample.url}" alt="${escapeHtml(sample.label)}" loading="lazy" />
        <span class="sample-tile-label">${escapeHtml(sample.label)}</span>
      `;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        setSampleDrawerOpen(false);
        runAnalysis({ useSample: true, sampleName: sample.name });
      });
      container.appendChild(btn);
    });
    updateActiveSampleTiles();
  }

  async function loadSamples() {
    try {
      const res = await fetch("/api/samples");
      const data = await res.json();
      if (!res.ok || !data || !data.ok) return;
      state.samples = data.samples || [];
      state.defaultSample = data.default || null;
      const countText = `${state.samples.length} ${state.samples.length === 1 ? "photo" : "photos"}`;
      if (el.sampleCountBadge) el.sampleCountBadge.textContent = countText;
      if (el.heroSampleCountBadge) el.heroSampleCountBadge.textContent = countText;
      renderSampleGrid(el.sampleGridHero);
      renderSampleGrid(el.sampleGridDrawer);
      if (el.heroSamplesBlock) el.heroSamplesBlock.hidden = state.samples.length === 0;
    } catch (_err) {
      // Silently ignore if sample listing is unavailable
    }
  }

  async function runAnalysis({ file = null, useSample = false, sampleName = null } = {}) {
    if (state.isLoading) return;

    if (!useSample && file) {
      const err = validateFile(file);
      if (err) {
        showError("Invalid File", err);
        return;
      }
      state.lastFile = file;
      state.useSample = false;
      state.sampleName = null;
    } else if (useSample) {
      state.useSample = true;
      state.sampleName = sampleName || state.sampleName || state.defaultSample;
      state.lastFile = null;
    } else if (!state.lastFile && !state.useSample) {
      showError("No Image Selected", "Upload a JPG/PNG image or click Try Sample Coin Image.");
      return;
    }

    updateActiveSampleTiles();

    const params = getParams();
    const formData = new FormData();
    formData.append("min_area", String(params.min_area));
    formData.append("kernel_size", String(params.kernel_size));
    formData.append("blur_size", String(params.blur_size));
    formData.append("row_band", String(params.row_band));

    if (state.useSample) {
      formData.append("use_sample", "true");
      if (state.sampleName) formData.append("sample_name", state.sampleName);
    } else {
      formData.append("image", state.lastFile, state.lastFile.name);
    }

    hideError();
    setLoading(true);
    el.rerunParamsBtn.disabled = false;

    try {
      const res = await fetch("/api/analyze", { method: "POST", body: formData });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data || !data.ok) {
        const message = (data && data.error) || `Server returned an unexpected error (HTTP ${res.status}).`;
        const diag = data && data.diagnostics;
        state.result = null;
        state.diagnostics = diag || null;

        if (diag && diag.images) {
          renderDiagnosticsView(diag);
          const meta = [
            `Otsu T=${diag.metadata.otsu_threshold}`,
            `Raw contours: ${diag.metadata.raw_contours}`,
            `Filtered: ${diag.metadata.filtered_noise}`,
            `Min Area: ${diag.params.min_area} px²`,
          ];
          showError("No Coins Detected", message, meta);
        } else {
          showError("Unable to Analyze Image", message);
        }
        return;
      }

      state.diagnostics = null;
      state.result = data;
      renderResults(data);
      el.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (_err) {
      showError(
        "Connection Error",
        "Could not reach the Flask OpenCV backend (/api/analyze). Make sure the server is running."
      );
    } finally {
      setLoading(false);
    }
  }

  function updateToolbar(filename, params) {
    el.activeFilename.textContent = filename;
    el.activeResizeBadge.textContent = "600×600 px";
    el.activeParamsBadge.textContent = `Min ${params.min_area} px² · Morph ${params.kernel_size}×${params.kernel_size}`;
    el.actionBar.hidden = false;
    el.uploadHero.hidden = true;
    el.rerunParamsBtn.disabled = false;
  }

  function renderDiagnosticsView(diag) {
    updateToolbar(diag.filename, diag.params);
    el.resultsSection.hidden = false;
    el.navPipelineBtn.disabled = false;
    el.navTableBtn.disabled = true;

    el.statTotalCoins.textContent = "0";
    el.statNoiseMeta.textContent = `${diag.metadata.filtered_noise} noise filtered`;
    el.statAvgArea.textContent = "—";
    el.statAvgCirc.textContent = "—";
    el.statAvgAspect.textContent = "—";
    el.statImageSize.textContent = "600×600 px";
    el.statOrigSize.textContent = `input: ${diag.original_size.width}×${diag.original_size.height}`;

    el.imgOriginal.src = diag.images.original_rgb;
    el.imgPreprocessing.src = diag.images.preprocessing;
    el.imgOtsu.src = diag.images.otsu;
    el.imgMorphology.src = diag.images.morphology;
    el.imgContours.src = diag.images.original_rgb;

    el.panelBlurTag.textContent = `600×600`;
    el.panelPreprocFoot.textContent = `600×600 Grayscale + Gaussian Blur (${diag.params.blur_size}×${diag.params.blur_size})`;
    el.panelOtsuTag.textContent = `T = ${diag.metadata.otsu_threshold}`;
    el.panelOtsuFoot.textContent = diag.metadata.mask_inverted
      ? "Auto-inverted: coins white (255) · bg black (0)"
      : "Coins white (255) · Background black (0)";
    el.panelMorphTag.textContent = `${diag.params.kernel_size}×${diag.params.kernel_size}`;
    el.panelMorphFoot.textContent = `Opening → Closing (${diag.params.kernel_size}×${diag.params.kernel_size} kernel)`;
    el.panelContourTitle.textContent = "0 Coins Detected";
    el.panelContourCount.textContent = "0 coins";

    el.sumCardSubtitle.textContent = "600×600 px · 0 Coins";
    el.sumAvgSwatch.style.backgroundColor = "#E5DAC0";
    el.sumMeanR.textContent = "—";
    el.sumMeanG.textContent = "—";
    el.sumMeanB.textContent = "—";
    el.sumResize.textContent = "600×600 px";
    el.sumTotalCoins.textContent = "0 coins";
    el.sumArea.textContent = "—";
    el.sumPerimeter.textContent = "—";
    el.sumAspect.textContent = "—";
    el.sumCircularity.textContent = "—";

    el.tableCountBadge.textContent = "0 rows";
    el.coinTableBody.innerHTML = `<tr class="empty-row"><td colspan="7">No contours passed Min Area (${diag.params.min_area} px²). Open Params to adjust and re-run.</td></tr>`;
    el.coinTableFoot.innerHTML = "";

    el.downloadContourBtn.disabled = true;
    el.exportCsvBtn.disabled = true;
    el.exportJsonBtn.disabled = true;
  }

  function renderResults(data) {
    const s = data.summary;
    const p = data.params;
    const m = data.metadata;

    updateToolbar(data.filename, p);
    el.resultsSection.hidden = false;
    el.navPipelineBtn.disabled = false;
    el.navTableBtn.disabled = false;
    el.downloadContourBtn.disabled = false;
    el.exportCsvBtn.disabled = false;
    el.exportJsonBtn.disabled = false;

    // Top Summary Strip
    el.statTotalCoins.textContent = String(s.total_coins);
    el.statNoiseMeta.textContent = `${m.filtered_noise} noise filtered · ${m.raw_contours} raw`;
    el.statAvgArea.textContent = Math.round(s.mean_area).toLocaleString();
    el.statAvgCirc.textContent = s.mean_circularity.toFixed(3);
    el.statAvgAspect.textContent = s.mean_aspect_ratio.toFixed(3);
    el.statImageSize.textContent = s.image_size;
    el.statOrigSize.textContent = `input: ${data.original_size.width}×${data.original_size.height}`;

    // 2×3 Pipeline Images
    el.imgOriginal.src = data.images.original_rgb;
    el.imgPreprocessing.src = data.images.preprocessing;
    el.imgOtsu.src = data.images.otsu;
    el.imgMorphology.src = data.images.morphology;
    el.imgContours.src = data.images.contours;

    el.panelBlurTag.textContent = "600×600";
    el.panelPreprocFoot.textContent = `600×600 Grayscale + Gaussian Blur (${p.blur_size}×${p.blur_size})`;
    el.panelOtsuTag.textContent = `T = ${m.otsu_threshold}`;
    el.panelOtsuFoot.textContent = m.mask_inverted
      ? "Auto-inverted mask: coins white (255) · bg black (0)"
      : "Coins white (255) · Background black (0)";
    el.panelMorphTag.textContent = `${p.kernel_size}×${p.kernel_size}`;
    el.panelMorphFoot.textContent = `Opening (noise) → Closing (holes) · ${p.kernel_size}×${p.kernel_size}`;
    el.panelContourTitle.textContent = `Detected Coins`;
    el.panelContourCount.textContent = `${s.total_coins} ${s.total_coins === 1 ? "coin" : "coins"}`;

    // Panel 6 Summary Card
    el.sumCardSubtitle.textContent = `600×600 px · ${s.total_coins} ${s.total_coins === 1 ? "Coin" : "Coins"}`;
    el.sumAvgSwatch.style.backgroundColor = s.mean_hex;
    el.sumMeanR.textContent = s.mean_r.toFixed(1);
    el.sumMeanG.textContent = s.mean_g.toFixed(1);
    el.sumMeanB.textContent = s.mean_b.toFixed(1);
    el.sumResize.textContent = s.image_size;
    el.sumTotalCoins.textContent = `${s.total_coins} ${s.total_coins === 1 ? "coin" : "coins"}`;
    el.sumArea.textContent = `${Math.round(s.mean_area).toLocaleString()} px²`;
    el.sumPerimeter.textContent = `${s.mean_perimeter.toFixed(1)} px`;
    el.sumAspect.textContent = s.mean_aspect_ratio.toFixed(3);
    el.sumCircularity.textContent = s.mean_circularity.toFixed(3);

    renderTable();
  }

  function renderTable() {
    if (!state.result) return;
    const { coins, summary } = state.result;
    const q = state.searchQuery.trim().toLowerCase();

    const filtered = coins.filter((c) => {
      if (!q) return true;
      return c.label.toLowerCase().includes(q) || String(c.id).includes(q);
    });

    const sorted = [...filtered].sort((a, b) => {
      const av = a[state.sortKey];
      const bv = b[state.sortKey];
      return state.sortDir === "asc" ? av - bv : bv - av;
    });

    el.tableCountBadge.textContent = `${sorted.length} ${sorted.length === 1 ? "row" : "rows"}`;

    if (sorted.length === 0) {
      el.coinTableBody.innerHTML = `<tr class="empty-row"><td colspan="7">No coins match filter "${escapeHtml(state.searchQuery)}".</td></tr>`;
    } else {
      el.coinTableBody.innerHTML = sorted
        .map((c) => {
          const circPct = Math.max(0, Math.min(100, c.circularity * 100)).toFixed(0);
          return `
            <tr>
              <td><span class="coin-id-badge">${escapeHtml(c.label)}</span></td>
              <td>${Math.round(c.area).toLocaleString()}</td>
              <td>${c.perimeter.toFixed(1)}</td>
              <td>${c.aspect_ratio.toFixed(3)}</td>
              <td>
                <div class="circ-cell">
                  <div class="circ-bar" title="Circularity ${circPct}%">
                    <div class="circ-fill" style="width:${circPct}%"></div>
                  </div>
                  <span>${c.circularity.toFixed(3)}</span>
                </div>
              </td>
              <td>
                <div class="rgb-swatch-cell">
                  <span class="rgb-swatch" style="background:${c.hex_color}" title="${c.hex_color}"></span>
                  <div class="rgb-text">
                    <span>${Math.round(c.mean_r)}, ${Math.round(c.mean_g)}, ${Math.round(c.mean_b)}</span>
                    <small>${c.hex_color.toUpperCase()}</small>
                  </div>
                </div>
              </td>
              <td>(${c.bbox.x}, ${c.bbox.y}) · ${c.bbox.w}×${c.bbox.h}</td>
            </tr>
          `;
        })
        .join("");
    }

    el.coinTableFoot.innerHTML = `
      <tr>
        <td>AVG</td>
        <td>${Math.round(summary.mean_area).toLocaleString()} px²</td>
        <td>${summary.mean_perimeter.toFixed(1)} px</td>
        <td>${summary.mean_aspect_ratio.toFixed(3)}</td>
        <td>${summary.mean_circularity.toFixed(3)}</td>
        <td>
          <div class="rgb-swatch-cell">
            <span class="rgb-swatch" style="background:${summary.mean_hex}"></span>
            <div class="rgb-text">
              <span>${summary.mean_r.toFixed(1)}, ${summary.mean_g.toFixed(1)}, ${summary.mean_b.toFixed(1)}</span>
              <small>${summary.mean_hex.toUpperCase()}</small>
            </div>
          </div>
        </td>
        <td>600×600 px (${summary.total_coins} coins)</td>
      </tr>
    `;

    // Update sort button indicators
    document.querySelectorAll(".sort-btn").forEach((btn) => {
      const key = btn.getAttribute("data-sort");
      btn.classList.toggle("is-asc", key === state.sortKey && state.sortDir === "asc");
      btn.classList.toggle("is-desc", key === state.sortKey && state.sortDir === "desc");
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function getBaseFilename() {
    const raw = (state.result && state.result.filename) || (state.diagnostics && state.diagnostics.filename) || "coins";
    return raw.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "_") || "coins";
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadDataUrl(dataUrl, filename) {
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function exportJson() {
    if (!state.result) return;
    const payload = {
      filename: state.result.filename,
      original_size: state.result.original_size,
      resized_size: state.result.resized_size,
      params: state.result.params,
      metadata: state.result.metadata,
      summary: state.result.summary,
      coins: state.result.coins,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    downloadBlob(blob, `${getBaseFilename()}_coin_features.json`);
  }

  function exportCsv() {
    if (!state.result) return;
    const headers = [
      "coin_id",
      "label",
      "area_px2",
      "perimeter_px",
      "aspect_ratio",
      "circularity",
      "mean_r",
      "mean_g",
      "mean_b",
      "hex_color",
      "bbox_x",
      "bbox_y",
      "bbox_w",
      "bbox_h",
    ];
    const rows = state.result.coins.map((c) => [
      c.id,
      c.label,
      c.area,
      c.perimeter,
      c.aspect_ratio,
      c.circularity,
      c.mean_r,
      c.mean_g,
      c.mean_b,
      c.hex_color,
      c.bbox.x,
      c.bbox.y,
      c.bbox.w,
      c.bbox.h,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    downloadBlob(blob, `${getBaseFilename()}_coin_features.csv`);
  }

  // ---- Inspect / Zoom Modal ----
  function getPanelMeta(panelKey) {
    const active = state.result || state.diagnostics;
    if (!active) return null;
    const p = active.params;
    const m = active.metadata;
    const imgs = active.images;
    const map = {
      original_rgb: {
        title: "1. Original RGB (600×600 px)",
        src: imgs.original_rgb,
        caption: `Resized from ${active.original_size.width}×${active.original_size.height} px to 600×600 px.`,
        file: `${getBaseFilename()}_01_original_600x600.png`,
      },
      preprocessing: {
        title: "2. Preprocessing (600×600 Grayscale + Blur)",
        src: imgs.preprocessing,
        caption: `Grayscale conversion followed by Gaussian Blur (${p.blur_size}×${p.blur_size} kernel).`,
        file: `${getBaseFilename()}_02_preprocessing_gray_blur.png`,
      },
      otsu: {
        title: "3. Otsu Thresholding",
        src: imgs.otsu,
        caption: `Automatic threshold T = ${m.otsu_threshold}. ${m.mask_inverted ? "Auto-inverted so coins are white (255)." : "Foreground coins white (255), background black (0)."}`,
        file: `${getBaseFilename()}_03_otsu_mask.png`,
      },
      morphology: {
        title: `4. Morphology (Opening + Closing · ${p.kernel_size}×${p.kernel_size})`,
        src: imgs.morphology,
        caption: `Opening removes exterior noise, Closing fills interior holes (${p.kernel_size}×${p.kernel_size} kernel).`,
        file: `${getBaseFilename()}_04_morphology_mask.png`,
      },
      contours: {
        title: state.result
          ? `5. Detected Coins (${state.result.summary.total_coins} Coins)`
          : "5. Detected Coins (0 Coins)",
        src: imgs.contours || imgs.original_rgb,
        caption: `RETR_EXTERNAL contour detection · Min Area > ${p.min_area} px² · Sorted top-to-bottom, left-to-right.`,
        file: `${getBaseFilename()}_05_detected_contours.png`,
      },
      summary_card: {
        title: "6. Feature Summary Card",
        src: null,
        caption: "Averaged RGB color and shape features across all detected coins (600×600 px).",
        file: null,
      },
    };
    return map[panelKey] || null;
  }

  function openModal(panelKey) {
    const idx = PANEL_ORDER.indexOf(panelKey);
    if (idx === -1 || (!state.result && !state.diagnostics)) return;
    state.modalIndex = idx;
    renderModal();
    el.inspectModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function renderModal() {
    const key = PANEL_ORDER[state.modalIndex];
    const meta = getPanelMeta(key);
    if (!meta) return;

    el.modalStepBadge.textContent = `PANEL ${state.modalIndex + 1} / 6`;
    el.modalTitle.textContent = meta.title;
    el.modalCaption.textContent = meta.caption;

    if (key === "summary_card") {
      el.modalImage.hidden = true;
      el.modalSummaryClone.hidden = false;
      el.modalDownloadBtn.hidden = true;
      const body = document.querySelector(".summary-panel-body");
      el.modalSummaryClone.innerHTML = body ? body.outerHTML : "";
    } else {
      el.modalSummaryClone.hidden = true;
      el.modalImage.hidden = false;
      el.modalImage.src = meta.src;
      el.modalImage.alt = meta.title;
      el.modalDownloadBtn.hidden = false;
      el.modalDownloadBtn.onclick = () => downloadDataUrl(meta.src, meta.file);
    }
  }

  function closeModal() {
    el.inspectModal.hidden = true;
    document.body.style.overflow = "";
  }

  function stepModal(delta) {
    state.modalIndex = (state.modalIndex + delta + PANEL_ORDER.length) % PANEL_ORDER.length;
    renderModal();
  }

  function resetAll() {
    state.lastFile = null;
    state.useSample = false;
    state.sampleName = null;
    state.result = null;
    state.diagnostics = null;
    state.searchQuery = "";
    state.sortKey = "id";
    state.sortDir = "asc";
    el.coinSearchInput.value = "";
    el.fileInput.value = "";
    hideError();
    setSampleDrawerOpen(false);
    updateActiveSampleTiles();
    el.actionBar.hidden = true;
    el.resultsSection.hidden = true;
    el.uploadHero.hidden = false;
    el.navPipelineBtn.disabled = true;
    el.navTableBtn.disabled = true;
    el.rerunParamsBtn.disabled = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---- Wire Event Listeners ----
  el.toggleSettingsBtn.addEventListener("click", toggleDrawer);
  el.errorOpenParamsBtn.addEventListener("click", () => {
    setDrawerOpen(true);
    el.settingsDrawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  el.dismissErrorBtn.addEventListener("click", hideError);

  el.minAreaRange.addEventListener("input", () => {
    el.minAreaInput.value = el.minAreaRange.value;
    syncParamReadouts();
  });
  el.minAreaInput.addEventListener("input", () => {
    const val = clampInt(el.minAreaInput.value, 10, 50000, DEFAULTS.min_area);
    el.minAreaRange.value = String(Math.min(5000, Math.max(50, val)));
    syncParamReadouts();
  });

  el.rowBandRange.addEventListener("input", () => {
    el.rowBandInput.value = el.rowBandRange.value;
    syncParamReadouts();
  });
  el.rowBandInput.addEventListener("input", () => {
    const val = clampInt(el.rowBandInput.value, 10, 300, DEFAULTS.row_band);
    el.rowBandRange.value = String(Math.min(150, Math.max(10, val)));
    syncParamReadouts();
  });

  el.kernelSelect.addEventListener("change", syncParamReadouts);
  el.blurSelect.addEventListener("change", syncParamReadouts);

  el.resetParamsBtn.addEventListener("click", resetParams);
  el.rerunParamsBtn.addEventListener("click", () => runAnalysis());

  // Navigation pills
  el.navUploadBtn.addEventListener("click", openFilePicker);
  el.navPipelineBtn.addEventListener("click", () => {
    el.pipelineSection.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  el.navTableBtn.addEventListener("click", () => {
    el.tableSection.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  el.brandHomeBtn.addEventListener("click", (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Upload buttons & Drag-and-Drop
  el.chooseFileBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openFilePicker();
  });
  el.changeImageBtn.addEventListener("click", openFilePicker);

  el.trySampleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    runAnalysis({ useSample: true, sampleName: state.defaultSample || "koin4.jpeg" });
  });
  el.trySampleInlineBtn.addEventListener("click", () => {
    setSampleDrawerOpen(el.sampleDrawer.hidden);
  });
  if (el.closeSampleDrawerBtn) {
    el.closeSampleDrawerBtn.addEventListener("click", () => setSampleDrawerOpen(false));
  }
  el.resetAllBtn.addEventListener("click", resetAll);

  el.fileInput.addEventListener("change", () => {
    const file = el.fileInput.files && el.fileInput.files[0];
    if (file) runAnalysis({ file });
  });

  el.dropzone.addEventListener("click", openFilePicker);
  el.dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openFilePicker();
    }
  });

  ["dragenter", "dragover"].forEach((evt) => {
    el.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropzone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    el.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropzone.classList.remove("is-dragover");
    });
  });

  el.dropzone.addEventListener("drop", (e) => {
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length > 0) {
      runAnalysis({ file: files[0] });
    }
  });

  // Table search & sorting
  el.coinSearchInput.addEventListener("input", () => {
    state.searchQuery = el.coinSearchInput.value;
    renderTable();
  });

  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-sort");
      if (!key) return;
      if (state.sortKey === key) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortKey = key;
        state.sortDir = key === "id" ? "asc" : "desc";
      }
      renderTable();
    });
  });

  // Exports
  el.exportJsonBtn.addEventListener("click", exportJson);
  el.exportCsvBtn.addEventListener("click", exportCsv);
  el.downloadContourBtn.addEventListener("click", () => {
    if (state.result && state.result.images.contours) {
      downloadDataUrl(state.result.images.contours, `${getBaseFilename()}_05_detected_contours.png`);
    }
  });

  // Pipeline panel zoom modal
  document.querySelectorAll(".panel-card").forEach((card) => {
    const panelKey = card.getAttribute("data-panel");
    card.addEventListener("click", () => openModal(panelKey));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openModal(panelKey);
      }
    });
  });

  el.modalPrevBtn.addEventListener("click", () => stepModal(-1));
  el.modalNextBtn.addEventListener("click", () => stepModal(1));
  el.modalCloseBtn.addEventListener("click", closeModal);
  el.inspectModal.addEventListener("click", (e) => {
    if (e.target === el.inspectModal) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (el.inspectModal.hidden) return;
    if (e.key === "Escape") closeModal();
    if (e.key === "ArrowLeft") stepModal(-1);
    if (e.key === "ArrowRight") stepModal(1);
  });

  syncParamReadouts();
  loadSamples();
})();
