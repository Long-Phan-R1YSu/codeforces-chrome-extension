// const PENDING_KEY = "cfPendingHighlight";
// const NOTIFIED_KEY = "cfNotifiedSubmissionId";

// let lastCheckedId = 0;
// let lastNotifiedState = null;
// let isFirstCheck = true;

// let timerId = null;
// let idleStreak = 0;
// let isChecking = false; // khóa chống chạy chồng nhiều checkStatus() cùng lúc
// const FAST_INTERVAL = 2000;
// const IDLE_INTERVAL_CAP = 15000;
// const IDLE_GROW_STEP = 2000;

// function isExtensionContextValid() {
//       try {
//             return !!chrome.runtime?.id;
//       } catch (e) {
//             return false;
//       }
// }

// // ── Tự nhận diện handle từ trang, giống hệt cách sidebar.js làm ──
// function getMyHandleFromPage() {
//       const el = document.querySelector(".lang-chooser a[href^='/profile/']");
//       return el?.innerText?.trim() || null;
// }

// async function getNotifiedId() {
//       if (!isExtensionContextValid()) return 0;
//       try {
//             const data = await chrome.storage.local.get({ [NOTIFIED_KEY]: 0 });
//             return data[NOTIFIED_KEY] || 0;
//       } catch (e) {
//             return 0;
//       }
// }

// async function setNotifiedId(id) {
//       if (!isExtensionContextValid()) return;
//       try {
//             await chrome.storage.local.set({ [NOTIFIED_KEY]: id });
//       } catch (e) {
//             /* ignore */
//       }
// }

// chrome.storage.onChanged.addListener((changes, area) => {
//       if (area === "local" && changes[PENDING_KEY]?.newValue) {
//             wakeUp();
//       }
// });

// function wakeUp() {
//       idleStreak = 0;

//       // Nếu đang có 1 checkStatus() chạy dở (mid-fetch), không cần schedule thêm
//       // một lần nữa — khi nó chạy xong sẽ tự scheduleNext(FAST_INTERVAL) do
//       // hadActivity/idleStreak reset. Tránh tạo ra 2 checkStatus() chạy song song.
//       if (isChecking) return;

//       if (timerId) {
//             clearTimeout(timerId);
//             scheduleNext(0);
//       }
// }

// const VERDICT_MAP = {
//       OK: { emoji: "🎉", label: "ACCEPTED" },
//       WRONG_ANSWER: { emoji: "❌", label: "WRONG ANSWER" },
//       TIME_LIMIT_EXCEEDED: { emoji: "⏰", label: "TIME LIMIT EXCEEDED" },
//       MEMORY_LIMIT_EXCEEDED: { emoji: "💾", label: "MEMORY LIMIT EXCEEDED" },
//       RUNTIME_ERROR: { emoji: "💥", label: "RUNTIME ERROR" },
//       COMPILATION_ERROR: { emoji: "🛠️", label: "COMPILATION ERROR" },
//       CHALLENGED: { emoji: "⚔️", label: "HACKED" },
//       PRESENTATION_ERROR: { emoji: "📄", label: "PRESENTATION ERROR" },
//       IDLENESS_LIMIT_EXCEEDED: {
//             emoji: "🐌",
//             label: "IDLENESS LIMIT EXCEEDED",
//       },
//       SECURITY_VIOLATED: { emoji: "🚫", label: "SECURITY VIOLATED" },
//       CRASHED: { emoji: "💀", label: "CRASHED" },
//       SKIPPED: { emoji: "⏭️", label: "SKIPPED" },
//       REJECTED: { emoji: "🚷", label: "REJECTED" },
//       FAILED: { emoji: "⚠️", label: "FAILED" },
// };

// function buildProblemLabel(sub) {
//       return `${sub.problem.index} - ${sub.problem.name}`;
// }

// async function checkStatus() {
//       if (!isExtensionContextValid()) {
//             if (timerId) clearTimeout(timerId);
//             return;
//       }

//       // Nếu đã có 1 lần check đang chạy, bỏ qua lần gọi này thay vì chạy chồng.
//       if (isChecking) return;
//       isChecking = true;

//       const handle = getMyHandleFromPage();
//       if (!handle) {
//             isChecking = false;
//             // Chưa đăng nhập, hoặc trang chưa load xong phần lang-chooser
//             scheduleNext(IDLE_INTERVAL_CAP);
//             return;
//       }

//       let hadActivity = false;

//       try {
//             const res = await fetch(
//                   `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=1`,
//             );
//             if (!res.ok) throw new Error("Network response was not ok");
//             const data = await res.json();
//             if (data.status !== "OK" || data.result.length === 0) {
//                   scheduleNext(nextDelay(false));
//                   return;
//             }

//             const latest = data.result[0];
//             const problemLabel = buildProblemLabel(latest);

//             if (isFirstCheck) {
//                   lastCheckedId = latest.id;
//                   lastNotifiedState = latest.verdict || "PENDING";
//                   isFirstCheck = false;
//                   scheduleNext(nextDelay(false));
//                   return;
//             }

//             if (latest.id !== lastCheckedId) {
//                   lastCheckedId = latest.id;
//                   lastNotifiedState = null;
//             }

//             const notifiedId = await getNotifiedId();

//             if (!latest.verdict) {
//                   hadActivity = true;
//                   if (
//                         lastNotifiedState !== "PENDING" &&
//                         notifiedId !== latest.id
//                   ) {
//                         lastNotifiedState = "PENDING";
//                         showNotification(
//                               `📤 Submitted ${problemLabel} — waiting to be judged...`,
//                               "pending",
//                         );
//                   }
//                   scheduleNext(nextDelay(hadActivity));
//                   return;
//             }

//             if (latest.verdict === "TESTING") {
//                   hadActivity = true;
//                   lastNotifiedState = "TESTING";
//                   const passed = latest.passedTestCount ?? 0;
//                   if (notifiedId !== latest.id) {
//                         showNotification(
//                               `⏳ Testing ${problemLabel} — passed ${passed} test${passed === 1 ? "" : "s"} so far...`,
//                               "testing",
//                         );
//                   }
//                   scheduleNext(nextDelay(hadActivity));
//                   return;
//             }

//             if (
//                   lastNotifiedState !== latest.verdict &&
//                   notifiedId !== latest.id
//             ) {
//                   lastNotifiedState = latest.verdict;
//                   hadActivity = true;

//                   const info = VERDICT_MAP[latest.verdict] || {
//                         emoji: "❓",
//                         label: latest.verdict,
//                   };
//                   const passed = latest.passedTestCount ?? 0;

//                   const message =
//                         latest.verdict === "OK"
//                               ? `${info.emoji} ${info.label} ${problemLabel}! Passed ${passed} test${passed === 1 ? "" : "s"}!`
//                               : `${info.emoji} ${info.label} on ${problemLabel} — passed ${passed} test${passed === 1 ? "" : "s"}.`;

//                   showNotification(
//                         message,
//                         latest.verdict === "OK" ? "success" : "failed",
//                   );
//                   await setNotifiedId(latest.id);
//             }

//             scheduleNext(nextDelay(hadActivity));
//       } catch (e) {
//             console.error(e);
//             scheduleNext(nextDelay(false));
//       } finally {
//             isChecking = false;
//       }
// }

// function nextDelay(hadActivity) {
//       if (hadActivity) {
//             idleStreak = 0;
//             return FAST_INTERVAL;
//       }
//       idleStreak++;
//       return Math.min(
//             FAST_INTERVAL + idleStreak * IDLE_GROW_STEP,
//             IDLE_INTERVAL_CAP,
//       );
// }

// function scheduleNext(delay) {
//       if (timerId) clearTimeout(timerId);
//       timerId = setTimeout(checkStatus, delay);
// }

// function showNotification(text, type) {
//       let toast = document.getElementById("cf-status-toast");
//       if (!toast) {
//             toast = document.createElement("div");
//             toast.id = "cf-status-toast";
//             toast.style.cssText = `
//             position: fixed; bottom: 20px; right: 20px; z-index: 9999;
//             color: white; padding: 15px 25px;
//             border-radius: 8px; font-weight: bold; font-size: 14px;
//             box-shadow: 0 4px 12px rgba(0,0,0,0.5);
//             max-width: 360px; line-height: 1.4;
//             transition: background-color 0.2s ease;
//         `;
//             document.body.appendChild(toast);
//       }

//       const colors = {
//             pending: "#6c757d",
//             testing: "#007bff",
//             success: "#28a745",
//             failed: "#dc3545",
//       };
//       toast.style.background = colors[type] || "#333";
//       toast.textContent = text;

//       if (type === "success" || type === "failed") {
//             clearTimeout(toast._hideTimer);
//             toast._hideTimer = setTimeout(() => toast.remove(), 6000);
//       }
// }

// scheduleNext(0);
