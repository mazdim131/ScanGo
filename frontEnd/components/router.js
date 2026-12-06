let routerState = {};
if (typeof window.routerState === "undefined") {
  window.routerState = routerState;
}

function isLoggedIn() {
  const role = String(sessionStorage.getItem("role") || "").trim().toLowerCase();
  return role === "teacher" || role === "admin";
}

function requireLoginFor(page) {
  const protectedPages = ["print", "input-siswa", "data-siswa", "data-guru"];
  return protectedPages.includes(page);
}

function navigateTo(page) {
  const content = document.getElementById("content");
  if (!content) return;

  // Bersihkan timer jam agar tidak ada interval ganda antar halaman
  if (window.clockInterval) {
    clearInterval(window.clockInterval);
    window.clockInterval = null;
  }
  if (window.trafficState && window.trafficState.clockTimer) {
    clearInterval(window.trafficState.clockTimer);
    window.trafficState.clockTimer = null;
  }

  // Guard: halaman tertentu wajib login dulu (role Guru/Admin)
  if (requireLoginFor(page) && !isLoggedIn()) {
    routerState.redirectAfterLogin = page;
    page = "login";
  }

  content.innerHTML = "";

  switch (page) {
    case "dashboard":
      if (typeof renderDashboard !== "undefined") {
        content.innerHTML = renderDashboard();
        if (typeof initDashboardListener !== "undefined") initDashboardListener();
      } else {
        window.location.href = "/frontEnd/page/structure/dashboard.html";
      }
      break;
    case "login":
    case "sign-in":
      if (typeof window.renderSignIn === "function") {
        window.renderSignIn({ redirectTo: routerState.redirectAfterLogin || "" });
      } else {
        window.location.href = "/signin?next=" + encodeURIComponent(window.location.pathname);
      }
      break;
    case "input-siswa":
      if (typeof renderInputSiswa !== "undefined") {
        content.innerHTML = renderInputSiswa();
        if (typeof initInputSiswaListener !== "undefined") initInputSiswaListener();
      } else {
        window.location.href = "/frontEnd/page/structure/dashboard.html";
      }
      break;
    case "data-siswa":
    case "data-guru":
      if (typeof renderDataSiswa !== "undefined") {
        content.innerHTML = page === "data-siswa" ? renderDataSiswa() : renderDataGuru();
        if (typeof initDataTableListener !== "undefined") initDataTableListener();
      } else {
        window.location.href = "/frontEnd/page/structure/dashboard.html";
      }
      break;
    case "detail-siswa":
      if (typeof renderDetailSiswa !== "undefined") {
        content.innerHTML = renderDetailSiswa();
        if (typeof initDetailSiswaListener !== "undefined") initDetailSiswaListener(routerState);
      } else {
        window.location.href = "/frontEnd/page/structure/dashboard.html";
      }
      break;
    case "grafik":
    case "statistika":
      if (typeof renderGrafik !== "undefined") {
        content.innerHTML = renderGrafik();
        if (typeof initStatistikaListener !== "undefined") initStatistikaListener();
      } else {
        window.location.href = "/frontEnd/page/structure/statistika.html";
      }
      break;
    case "scan-rfid":
      if (typeof renderScanRfid !== "undefined") {
        content.innerHTML = renderScanRfid();
        if (typeof initScanRfid !== "undefined") initScanRfid();
      } else {
        window.location.href = "/frontEnd/page/structure/dashboard.html";
      }
      break;
    case "print":
      if (typeof renderPrint !== "undefined") {
        content.innerHTML = renderPrint();
        if (typeof initPrint !== "undefined") initPrint();
      } else {
        window.location.href = "/frontEnd/page/structure/dashboard.html";
      }
      break;
    case "traffic":
      if (typeof renderTraffic !== "undefined") {
        content.innerHTML = renderTraffic();
        if (typeof initTrafficListener !== "undefined") initTrafficListener();
      } else {
        window.location.href = "/frontEnd/page/structure/traffic.html";
      }
      break;
  }
}

document.addEventListener("DOMContentLoaded", function () {
  const savedImage = localStorage.getItem("profileImageBase64");
  if (savedImage) {
    const profileImg = document.getElementById("profileImage");
    if (profileImg) profileImg.src = savedImage;
    const sidebarImgs = document.querySelectorAll('.sidebar-menu img[src*="profiles"]');
    sidebarImgs.forEach((img) => (img.src = savedImage));
  }

  const path = window.location.pathname;
  if (path.includes("statistika")) {
    navigateTo("statistika");
  } else if (path.includes("traffic")) {
    navigateTo("traffic");
  } else if (path.includes("input")) {
    navigateTo("input-siswa");
  } else {
    navigateTo("dashboard");
  }
});
