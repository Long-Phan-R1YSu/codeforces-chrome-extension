let currentProblem = { contestId: null, index: null, name: "" };

// Codeforces thường in tiêu đề bài kèm sẵn chỉ số, ví dụ ".problem-statement .title"
// trả về "A. Insomnia cure". Nếu ta không cắt phần chỉ số này trước khi lưu lại,
// lúc hiển thị (index + ". " + name) sẽ bị lặp thành "A. A. Insomnia cure".
function stripLeadingIndex(rawTitle) {
      if (!rawTitle) return "";
      return rawTitle.replace(/^[A-Za-z0-9]+\.\s*/, "").trim();
}

function detectProblem() {
      const url = window.location.href;
      const contestMatch = url.match(/contest\/(\d+)\/problem\/([A-Z0-9]+)/);
      const problemsetMatch = url.match(
            /problemset\/problem\/(\d+)\/([A-Z0-9]+)/,
      );

      const rawTitle =
            document
                  .querySelector(".problem-statement .title")
                  ?.textContent.trim() || "Unknown";
      const cleanName = stripLeadingIndex(rawTitle) || rawTitle;

      if (contestMatch) {
            currentProblem = {
                  contestId: contestMatch[1],
                  index: contestMatch[2],
                  name: cleanName,
            };
      } else if (problemsetMatch) {
            currentProblem = {
                  contestId: problemsetMatch[1],
                  index: problemsetMatch[2],
                  name: cleanName,
            };
      }
}

function createModal() {
      // Giữ nguyên toàn bộ id/class cũ (#cf-fast-submit-modal, .modal-content,
      // .modal-header, #problem-title, .modal-body, .modal-footer, #close-modal,
      // #language-select, #code-textarea, .modal-footer, #submit-btn, .btn-primary).
      // Chỉ thêm mới: .code-editor-wrapper, #code-line-numbers, .modal-close-btn.
      const modalHTML = `
    <div id="cf-fast-submit-modal">
      <div class="modal-content">
        <div class="modal-header">
          <div>
            <strong id="problem-title"></strong>
          </div>
          <button id="close-modal" class="modal-close-btn" title="Đóng (Esc)">&times;</button>
        </div>

        <div class="modal-body">
          <select id="language-select" style="width:100%;margin-bottom:10px;padding:8px;">
            <!-- languages populate động -->
          </select>

          <div class="code-editor-wrapper">
            <div id="code-line-numbers" class="code-line-numbers" aria-hidden="true">1</div>
            <textarea id="code-textarea" spellcheck="false" placeholder="Dán code vào đây..."></textarea>
          </div>
        </div>

        <div class="modal-footer">
          <span id="cf-fast-submit-status" style="margin-right:auto;font-size:13px;font-weight:bold;"></span>
          <button id="submit-btn" class="btn-primary" style="padding:10px 20px;">Submit (Shift + Enter)</button>
        </div>
      </div>
    </div>
    `;

      document.body.insertAdjacentHTML("beforeend", modalHTML);
      const modal = document.getElementById("cf-fast-submit-modal");
      const textarea = document.getElementById("code-textarea");
      const lineNumbers = document.getElementById("code-line-numbers");

      // Hàm đóng modal dùng chung
      const closeModal = () => {
            modal.classList.remove("show");
            textarea.blur(); // Bỏ focus để tránh lỗi gõ phím
      };

      // 1. Sự kiện nút X
      document.getElementById("close-modal").onclick = closeModal;

      // 2. Sự kiện nhấn phím ESC
      window.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && modal.classList.contains("show")) {
                  closeModal();
            }
      });

      // 3. Click ra ngoài vùng modal-content để đóng (tùy chọn - rất tiện)
      modal.onclick = (e) => {
            if (e.target === modal) closeModal();
      };

      document.getElementById("submit-btn").onclick = handleSubmit;

      document
            .getElementById("language-select")
            .addEventListener("change", (e) => {
                  localStorage.setItem("cf-fast-submit-lang", e.target.value);
            });

      // ---------- Line numbers + auto-resize ----------
      const updateLineNumbers = () => {
            const lineCount = textarea.value.split("\n").length;
            let out = "";
            for (let i = 1; i <= lineCount; i++) out += i + "\n";
            lineNumbers.textContent = out.trimEnd() || "1";
      };

      const autoResize = () => {
            // Reset về auto trước để đo đúng scrollHeight, tránh chiều cao bị "kẹt"
            textarea.style.height = "auto";
            textarea.style.height = textarea.scrollHeight + "px";
      };

      const refreshEditor = () => {
            updateLineNumbers();
            autoResize();
      };

      textarea.addEventListener("input", refreshEditor);

      // ---------- Phím tắt trong khung code ----------
      textarea.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                  return;
            }

            // Tab để thụt lề thay vì nhảy focus sang nút Submit
            if (e.key === "Tab") {
                  e.preventDefault();
                  const start = textarea.selectionStart;
                  const end = textarea.selectionEnd;
                  const tab = "\t";

                  textarea.value =
                        textarea.value.slice(0, start) +
                        tab +
                        textarea.value.slice(end);

                  textarea.selectionStart = textarea.selectionEnd =
                        start + tab.length;

                  refreshEditor();
            }
      });

      // Khởi tạo số dòng/chiều cao ban đầu
      refreshEditor();

      return modal;
}

function showStatusMessage(msg, isError = false) {
      const el = document.getElementById("cf-fast-submit-status");
      if (!el) return;
      el.textContent = msg;
      el.style.color = isError ? "#f44336" : "#4CAF50";
}

async function populateLanguages() {
      const select = document.getElementById("language-select");
      if (select.options.length > 1) return; // Đã load rồi thì thôi

      select.innerHTML = "<option>Đang tải danh sách ngôn ngữ...</option>";

      try {
            let sourceSelect = document.querySelector(
                  'select[name="programTypeId"]',
            );

            if (!sourceSelect) {
                  const submitUrl = `https://codeforces.com/contest/${currentProblem.contestId}/submit`;
                  const res = await fetch(submitUrl, {
                        credentials: "include",
                  });
                  const html = await res.text();
                  const doc = new DOMParser().parseFromString(
                        html,
                        "text/html",
                  );
                  sourceSelect = doc.querySelector(
                        'select[name="programTypeId"]',
                  );
            }

            if (!sourceSelect) throw new Error("Không tìm thấy list ngôn ngữ");

            select.innerHTML = "";
            [...sourceSelect.options].forEach((opt) => {
                  const o = document.createElement("option");
                  o.value = opt.value;
                  o.textContent = opt.textContent.trim();
                  select.appendChild(o);
            });

            const savedLang = localStorage.getItem("cf-fast-submit-lang");
            if (
                  savedLang &&
                  [...select.options].some((o) => o.value === savedLang)
            ) {
                  select.value = savedLang;
            } else if (sourceSelect.value) {
                  select.value = sourceSelect.value;
            }
      } catch (err) {
            select.innerHTML = '<option value="">Lỗi tải ngôn ngữ</option>';
      }
}

function getCsrfToken() {
      const formCsrf = document.querySelector('form input[name="csrf_token"]');
      const metaCsrf = document.querySelector('meta[name="X-Csrf-Token"]');
      return formCsrf?.value ?? metaCsrf?.content ?? null;
}

async function handleSubmit() {
      const code = document.getElementById("code-textarea").value.trim();
      const lang = document.getElementById("language-select").value;

      if (!code || !currentProblem.contestId) {
            showStatusMessage("Code trống!", true);
            return;
      }

      const btn = document.getElementById("submit-btn");
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "🚀 Submitting...";
      showStatusMessage("Đang gửi...");

      try {
            const token = getCsrfToken();
            if (!token) throw new Error("Không tìm thấy CSRF token");

            const formData = new FormData();
            formData.set("submissionId", "");
            formData.set("submittedProblemIndex", currentProblem.index);
            formData.set("programTypeId", lang);
            formData.set("source", code);
            formData.set("tabSize", "4");
            formData.set("sourceCodePressed", "true");
            formData.set("csrf_token", token);

            const actionUrl = `https://codeforces.com/contest/${currentProblem.contestId}/submit?submittedProblemIndex=${currentProblem.index}`;

            await fetch(actionUrl, {
                  method: "POST",
                  body: formData,
                  credentials: "include",
            });

            showStatusMessage("Thành công!");
            window.open(
                  `https://codeforces.com/contest/${currentProblem.contestId}/my`,
                  "_blank",
            );

            document
                  .getElementById("cf-fast-submit-modal")
                  .classList.remove("show");
            document.getElementById("code-textarea").value = "";
      } catch (err) {
            showStatusMessage(err.message, true);
      } finally {
            btn.disabled = false;
            btn.textContent = originalText;
      }
}

// Lắng nghe phím tắt 'tt' để mở modal
let lastT = 0;
document.addEventListener("keydown", (e) => {
      const isTyping =
            e.target.tagName === "TEXTAREA" ||
            e.target.tagName === "INPUT" ||
            e.target.isContentEditable;

      // Sử dụng e.code === "KeyT" thay vì e.key.toLowerCase() === "t"
      if (e.code === "KeyT" && !isTyping) {
            const now = Date.now();
            if (now - lastT < 400) {
                  e.preventDefault();
                  detectProblem();
                  if (!currentProblem.contestId) return;

                  const modal =
                        document.getElementById("cf-fast-submit-modal") ||
                        createModal();
                  document.getElementById("problem-title").textContent =
                        `${currentProblem.index}. ${currentProblem.name}`;
                  modal.classList.add("show");
                  populateLanguages();
                  setTimeout(() => {
                        const textarea =
                              document.getElementById("code-textarea");
                        textarea.focus();
                        // Đảm bảo line numbers/chiều cao đúng nếu modal đã tồn tại
                        // từ lần mở trước với nội dung cũ.
                        textarea.dispatchEvent(new Event("input"));
                  }, 100);
                  lastT = 0;
                  return;
            }
            lastT = now;
      }
});

detectProblem();
