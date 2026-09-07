// CONTENT/content.js

// ─────────────────────────────────────────────
// PHẦN 1: THEME (dark/gruvbox/default) cho toàn trang Codeforces
// ─────────────────────────────────────────────
// function applyTheme(theme) {
//       const root = document.documentElement;

//       // Reset toàn bộ class theme cũ
//       root.classList.remove("dark-theme", "gruvbox-theme");

//       if (theme === "dark") {
//             root.classList.add("dark-theme");
//       } else if (theme === "gruvbox") {
//             root.classList.add("gruvbox-theme");
//       }
//       // Nếu là "default" thì không thêm class nào, giữ giao diện gốc Codeforces
// }

// // Áp dụng ngay khi trang bắt đầu load (document_start, tránh flicker)
// chrome.storage.sync.get({ selectedTheme: "default" }, (data) => {
//       applyTheme(data.selectedTheme);
// });

// // Lắng nghe đổi theme real-time từ Popup
// chrome.storage.onChanged.addListener((changes, area) => {
//       if (area === "sync" && changes.selectedTheme) {
//             applyTheme(changes.selectedTheme.newValue);
//       }
// });

// CONTENT/content.js
function applyTheme(theme) {
      const root = document.documentElement;
      // Xóa hết các class theme cũ
      root.classList.remove("dark-theme", "gruvbox-theme");

      // Thêm class mới nếu không phải là default
      if (theme === "dark") {
            root.classList.add("dark-theme");
      } else if (theme === "gruvbox") {
            root.classList.add("gruvbox-theme");
      }
}

// 1. Áp dụng ngay lập tức khi script chạy
chrome.storage.sync.get(["selectedTheme"], (data) => {
      applyTheme(data.selectedTheme || "default");
});

// 2. Lắng nghe thay đổi từ popup
chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "sync" && changes.selectedTheme) {
            applyTheme(changes.selectedTheme.newValue);
      }
});

// ─────────────────────────────────────────────
// PHẦN 2: AC PEEK — hiển thị submission AC của bạn bè
// ─────────────────────────────────────────────
(function () {
      const STORAGE_KEY = "cfAcPeekHandles";

      // ── Nhận diện trang problem + tách contestId/gymId + mã bài ──
      function detectProblem() {
            const path = window.location.pathname;

            const patterns = [
                  {
                        regex: /^\/contest\/(\d+)\/problem\/([A-Za-z0-9]+)/,
                        isGym: false,
                  },
                  {
                        regex: /^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/,
                        isGym: false,
                  },
                  {
                        regex: /^\/gym\/(\d+)\/problem\/([A-Za-z0-9]+)/,
                        isGym: true,
                  },
            ];

            for (const { regex, isGym } of patterns) {
                  const m = path.match(regex);
                  if (m) {
                        return {
                              contestId: +m[1],
                              index: m[2].toUpperCase(),
                              isGym,
                        };
                  }
            }
            return null;
      }

      async function getHandles() {
            const data = await chrome.storage.sync.get({ [STORAGE_KEY]: [] });
            return data[STORAGE_KEY] || [];
      }

      // ── Build link submission chuẩn theo participantType ──
      function buildSubmissionUrl(sub) {
            const contestId = sub.problem.contestId;
            const subId = sub.id;

            if (sub.author?.participantType === "PRACTICE") {
                  return `https://codeforces.com/problemset/submission/${contestId}/${subId}`;
            }
            return `https://codeforces.com/contest/${contestId}/submission/${subId}`;
      }

      // ── Tìm submission AC gần nhất của 1 handle cho đúng bài ──
      async function findLatestAC(handle, contestId, index) {
            try {
                  const res = await fetch(
                        `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=10000`,
                  );
                  const data = await res.json();
                  if (data.status !== "OK") return null;

                  const matches = data.result.filter(
                        (sub) =>
                              sub.verdict === "OK" &&
                              sub.problem.contestId === contestId &&
                              sub.problem.index === index,
                  );
                  if (matches.length === 0) return null;

                  // API trả về mới nhất trước, nhưng sort lại cho chắc
                  matches.sort(
                        (a, b) => b.creationTimeSeconds - a.creationTimeSeconds,
                  );
                  return matches[0];
            } catch (err) {
                  if (retry) {
                        await new Promise((r) => setTimeout(r, 1000));
                        return findLatestAC(handle, contestId, index, false);
                  }
                  console.warn(
                        `[CF AC Peek] Lỗi khi lấy submission của ${handle}:`,
                        err,
                  );
                  return null;
            }
      }

      // ── Tìm đúng vị trí cột phải (sidebar) để chèn box vào ──
      function findInsertionPoint() {
            // Ưu tiên các khối sidebar thật sự của Codeforces theo thứ tự cụ thể → chung
            const candidates = [
                  "#sidebar .roundbox", // khối đầu tiên trong sidebar chính
                  ".roundbox.sidebox",
                  ".sidebar .roundbox",
                  "#sidebar",
                  ".sidebar",
            ];

            for (const selector of candidates) {
                  const el = document.querySelector(selector);
                  if (el) return el;
            }
            return null;
      }

      // ── Dựng khung UI ──
      function buildBox() {
            const box = document.createElement("div");
            box.id = "cf-ac-peek-box";

            box.innerHTML = `
            <div class="cf-ac-peek-header">
                <span class="cf-ac-peek-title">Passed <span class="cf-ac-peek-count">[0]</span></span>
            </div>
            <ul class="cf-ac-peek-list"></ul>
        `;

            const insertionPoint = findInsertionPoint();

            if (insertionPoint) {
                  // Chèn box thành phần tử ĐẦU TIÊN trong sidebar, không thay thế nội dung có sẵn
                  insertionPoint.parentElement
                        ? insertionPoint.parentElement.insertBefore(
                                box,
                                insertionPoint,
                          )
                        : insertionPoint.insertBefore(
                                box,
                                insertionPoint.firstChild,
                          );
            } else {
                  // Fallback: chèn ngay sau tiêu đề trang
                  const title =
                        document.querySelector("h1") ||
                        document.querySelector(".title");
                  if (title && title.parentElement) {
                        title.parentElement.insertBefore(
                              box,
                              title.nextSibling,
                        );
                  } else {
                        document.body.appendChild(box);
                  }
            }

            return box;
      }

      function updateCount(box) {
            const count = box.querySelectorAll(".cf-ac-peek-list li").length;
            box.querySelector(".cf-ac-peek-count").textContent = `(${count})`;
      }

      function appendResult(box, handle, sub) {
            const list = box.querySelector(".cf-ac-peek-list");
            const li = document.createElement("li");

            const a = document.createElement("a");
            a.href = buildSubmissionUrl(sub);
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.title = `Xem submission AC của ${handle}`;

            const span = document.createElement("span");
            span.className = "cf-ac-peek-handle";
            span.textContent = handle;

            a.appendChild(span);
            li.appendChild(a);
            list.appendChild(li);

            updateCount(box);
      }

      async function run() {
            const problem = detectProblem();
            if (!problem) return;

            const handles = await getHandles();
            if (handles.length === 0) return;

            const box = buildBox();

            // Gọi API có delay để tránh bị rate limit / dồn request cùng lúc
            handles.forEach((handle, i) => {
                  setTimeout(async () => {
                        if (!document.body.contains(box)) return;
                        const sub = await findLatestAC(
                              handle,
                              problem.contestId,
                              problem.index,
                        );
                        if (sub) appendResult(box, handle, sub);
                  }, i * 1200);
            });
      }

      if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", run);
      } else {
            run();
      }
})();

/* ================================================
   BẢO VỆ CÔNG THỨC TOÁN KHỎI GOOGLE DỊCH
   ================================================ */
function protectMathFromTranslation() {
      document
            .querySelectorAll(".tex-span, .tex-equation, .MathJax, .math")
            .forEach((el) => {
                  el.classList.add("notranslate");
                  el.setAttribute("translate", "no");
            });
}

// Chạy nhiều lần vì Codeforces load toán động
function initMathProtection() {
      protectMathFromTranslation();

      const mathObserver = new MutationObserver((mutations) => {
            if (mutations.some((m) => m.addedNodes.length > 0)) {
                  protectMathFromTranslation();
            }
      });

      mathObserver.observe(document.body, {
            childList: true,
            subtree: true,
      });
}

// Khởi chạy
if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
            initMathProtection();
      });
} else {
      initMathProtection();
}
