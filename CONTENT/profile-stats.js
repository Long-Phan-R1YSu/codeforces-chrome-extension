/**
 * Codeforces Tools - Profile Language Stats Extension
 * Tách riêng file để dễ quản lý và bảo trì
 *
 * File này tự lấy dữ liệu (fetch API Codeforces) và tự render,
 * không phụ thuộc biến toàn cục từ file khác -> tránh race condition.
 */

document.addEventListener("DOMContentLoaded", () => {
      const profileRegex = /\/profile\/([^/]+)/;
      const match = window.location.pathname.match(profileRegex);

      if (match) {
            const handle = match[1];
            injectLanguageStats(handle);
      }
});

async function injectLanguageStats(handle) {
      // Tìm khu vực footer của khung User Activity
      const footer = document.querySelector(
            ".userActivityRoundBox ._UserActivityFrame_footer",
      );
      if (!footer) return;

      // Tạo hàng counter mới (hiển thị trạng thái loading trước)
      const langRow = document.createElement("div");
      langRow.className = "_UserActivityFrame_countersRow";
      langRow.style.marginTop = "16px";
      langRow.style.paddingTop = "14px";
      langRow.style.borderTop = "1px solid #e1e4e8";

      langRow.innerHTML = `
        <div class="_UserActivityFrame_counter" style="width: 100%; text-align: left; clear: both;">
            <div id="cf-lang-list" style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; min-height: 24px;">
                <span style="color: #888; font-size: 12px; font-style: italic;">⌛ Analyzing submission languages...</span>
            </div>
            <div class="_UserActivityFrame_counterDescription" style="margin-top: 6px; font-size: 11px; color: #555;">
                Most used programming languages (AC only)
            </div>
        </div>
    `;
      footer.appendChild(langRow);

      const listEl = document.getElementById("cf-lang-list");

      try {
            // 1. Lấy dữ liệu submission từ Codeforces API
            const res = await fetch(
                  `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=100000`,
            );

            if (!res.ok) {
                  throw new Error(`HTTP ${res.status}`);
            }

            const data = await res.json();

            if (data.status !== "OK") {
                  throw new Error(data.comment || "API returned FAILED");
            }

            // 2. Đếm ngôn ngữ, chỉ tính 1 lần cho mỗi bài đã AC (tránh đếm trùng
            //    nếu người dùng submit AC nhiều lần cho cùng 1 bài)
            const solvedProblems = new Set();
            const langCount = {};
            let totalAC = 0;

            for (const sub of data.result) {
                  if (sub.verdict !== "OK") continue;

                  const problemKey = `${sub.problem.contestId ?? sub.problem.problemsetName ?? ""}-${sub.problem.index}`;
                  if (solvedProblems.has(problemKey)) continue;

                  solvedProblems.add(problemKey);
                  langCount[sub.programmingLanguage] =
                        (langCount[sub.programmingLanguage] || 0) + 1;
                  totalAC++;
            }

            // 3. Nếu user chưa AC bài nào
            if (totalAC === 0) {
                  listEl.innerHTML =
                        "<span style='color: #888; font-size: 12px;'>No accepted submissions yet</span>";
                  return;
            }

            // 4. Lấy top 4 ngôn ngữ dùng nhiều nhất
            const sortedLangs = Object.entries(langCount)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 4);

            const langTagsHtml = sortedLangs
                  .map(([lang, count]) => {
                        const percentage = Math.round((count / totalAC) * 100);

                        let cleanName = lang
                              .replace(/GNU\s+|MS\s+/g, "")
                              .replace(/\s*\(.*?\)/g, "")
                              .trim();

                        let iconUrl = "";
                        if (cleanName.includes("C++")) {
                              iconUrl = chrome.runtime.getURL(
                                    "ASSET/cpp-svgrepo-com.svg",
                              );
                        } else if (
                              cleanName.includes("Python") ||
                              cleanName.includes("PyPy")
                        ) {
                              iconUrl = chrome.runtime.getURL(
                                    "ASSET/python-svgrepo-com.svg",
                              );
                        } else if (cleanName.includes("Java")) {
                              iconUrl = chrome.runtime.getURL(
                                    "ASSET/java-4-logo-svgrepo-com.svg",
                              );
                        }

                        const imgTag = iconUrl
                              ? `<img src="${iconUrl}" style="width:14px;height:14px;margin-right:6px;flex-shrink:0;vertical-align:middle;" alt="${cleanName}"/>`
                              : "";

                        return `
                        <div class="cf-lang-tag" style="
                            display: inline-flex;
                            align-items: center;
                            background-color: #f1f3f5;
                            border: 1px solid #e1e4e8;
                            border-radius: 4px;
                            padding: 3px 8px;
                            font-size: 12px;
                            font-family: Arial, sans-serif;
                            color: #333;
                            transition: all 0.2s ease;
                        " onmouseover="this.style.backgroundColor='#e8eaed';this.style.borderColor='#b4b9be';"
                          onmouseout="this.style.backgroundColor='#f1f3f5';this.style.borderColor='#e1e4e8';">
                            ${imgTag}
                            <strong style="color: #212529; font-weight: 600;">${cleanName}</strong>
                            <span style="margin-left: 5px; color: #6a737d; font-weight: normal;">${percentage}%</span>
                        </div>
                    `;
                  })
                  .join("");

            listEl.innerHTML = langTagsHtml;
      } catch (error) {
            // console.error("CF Tools Error:", error);
            // listEl.innerHTML =
            //       "<span style='color: #cc0000; font-size: 12px;'>❌ Connection error</span>";
      }
}
