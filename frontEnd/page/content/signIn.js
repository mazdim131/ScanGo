(function () {
  function getSafeNext(next) {
    return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  }

  window.renderSignIn = function (opts) {
    const content = document.getElementById("content");
    if (!content) return;
    const redirectTo = opts && opts.redirectTo ? String(opts.redirectTo) : "";

    content.innerHTML = `
        <div class="card animate__animated animate__zoomIn">
            <a href="/index.html" class="back-link"><i class="bi bi-house"></i> Kembali</a>
            <div class="left-panel">
                <div class="logo">
                    <a href="/index.html" class="d-flex gap-2 justify-content-center">
                        <img src="/frontEnd/assets/logo/partners/wikrama.png" alt="wikrama logo" width="60px">
                        <img src="/frontEnd/assets/logo/partners/pplg.png" alt="pplg logo" width="60px">
                    </a>
                </div>

                <h1>Masuk</h1>
                <p class="subtitle">Anda harus masuk untuk mengakses halaman ini</p>

                <div class="field-group">
                    <label for="email">Email</label>
                    <input type="email" id="email" placeholder="Enter your email" autocomplete="email" />
                </div>

                <div class="field-group">
                    <div class="field-header">
                        <label for="password">Password</label>
                        <a href="#" data-bs-toggle="modal" data-bs-target="#staticBackdrop" class="forgot-link">Lupa Password?</a>
                    </div>

                    <div class="password-wrapper">
                        <input type="password" id="password" placeholder="Enter your password" autocomplete="current-password" />
                        <i class="bi bi-eye-slash toggle-password" id="togglePassword"></i>
                    </div>
                </div>

                <button class="btn-signin">Masuk</button>

                <p class="create-account">Tidak memiliki akun? <a href="#">Hubungi staf Scango</a></p>
            </div>

            <div class="right-panel">
                <img src="/frontEnd/assets/background/9333f00957425e173ae553ca70f5b930.webp" alt="Login Banner" fetchpriority="high" decoding="async">
            </div>
        </div>

        <div class="modal fade" id="staticBackdrop" data-bs-backdrop="static" data-bs-keyboard="false" tabindex="-1" aria-labelledby="staticBackdropLabel" aria-hidden="true">
          <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
              <div class="modal-header">
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
              </div>
              <div class="modal-body">
                <p>Silahkan untuk menghubungi staf Scango untuk mengganti password!</p>
              </div>
              <div class="modal-footer">
                <button type="button" class="w-100 btn btn-success" data-bs-dismiss="modal">Mengerti</button>
              </div>
            </div>
          </div>
        </div>
    `;

    const togglePassword = document.querySelector("#togglePassword");
    const password = document.querySelector("#password");
    togglePassword.addEventListener("click", function () {
      const type = password.getAttribute("type") === "password" ? "text" : "password";
      password.setAttribute("type", type);
      this.classList.toggle("bi-eye");
      this.classList.toggle("bi-eye-slash");
    });

    const btnSignIn = document.querySelector(".btn-signin");
    const emailInput = document.querySelector("#email");
    const passwordInput = document.querySelector("#password");

    btnSignIn.addEventListener("click", async function (e) {
      e.preventDefault();
      const email = emailInput.value.trim();
      const passwordValue = passwordInput.value.trim();

      if (!email || !passwordValue) {
        showToast("Email dan Password tidak boleh kosong!", "danger");
        Swal.fire({
          title: "Login Gagal",
          icon: "error",
          draggable: true,
          customClass: { popup: "sweetalert-popup", confirmButton: "sweetalert-btn-error" },
          buttonsStyling: false,
        });
        return;
      }

      btnSignIn.innerText = "Memproses...";
      btnSignIn.disabled = true;

      try {
        const response = await fetch(`${API_BASE}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email: email, password: passwordValue }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Gagal Login!");

        const userRole = data.user.role ? data.user.role.trim().toLowerCase() : "";
        if (data.token) {
          sessionStorage.setItem("token", data.token);
        } else {
          sessionStorage.removeItem("token");
        }
        sessionStorage.setItem("role", data.user.role);
        sessionStorage.setItem("username", data.user.username || data.user.email);
        showToast("Login Berhasil! Selamat Datang.", "success");

        Swal.fire({
          title: "Login Berhasil",
          icon: "success",
          draggable: true,
          customClass: { popup: "sweetalert-popup", confirmButton: "sweetalert-btn-success" },
          buttonsStyling: false,
        }).then(() => {
          const params = new URLSearchParams(window.location.search);
          const next = getSafeNext(params.get("next"));
          const isTeacher = userRole === "teacher" || userRole === "admin";

          // SPA redirect target (dashboard router)
          if (redirectTo && typeof window.navigateTo === "function") {
            window.navigateTo(redirectTo);
            return;
          }

          if (next) {
            window.location.href = next;
            return;
          }

          if (isTeacher) {
            showToast("Menuju halaman dashboard", "success");
            window.location.href = "/frontEnd/page/structure/dashboard.html";
            return;
          }

          showToast("Menuju halaman utama", "success");
          window.location.href = "/index.html";
        });
      } catch (error) {
        showToast(`Error: ${error.message}`, "danger");
        Swal.fire({
          title: "Login Gagal",
          text: error.message,
          icon: "error",
          draggable: true,
          customClass: { popup: "sweetalert-popup", confirmButton: "sweetalert-btn-error" },
          buttonsStyling: false,
        });
        console.error("Error: ", error.message);
      } finally {
        btnSignIn.innerText = "Masuk";
        btnSignIn.disabled = false;
      }
    });
  };

  // Auto-render for standalone signIn.html page
  if (!window.__SIGNIN_SPA_MODE__) {
    window.renderSignIn();
  }
})();
