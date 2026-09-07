// Thay toàn bộ phần buttons.forEach(...) trong popup.js bằng:
document.addEventListener("DOMContentLoaded", () => {
      const select = document.getElementById("theme-select");

      chrome.storage.sync.get({ selectedTheme: "default" }, (data) => {
            select.value = data.selectedTheme;
      });

      select.addEventListener("change", () => {
            chrome.storage.sync.set({ selectedTheme: select.value });
      });
});

/// logic quản lý handle (thêm, hiển thị, xóa)
const STORAGE_KEY = "cfAcPeekHandles";

const form = document.getElementById("add-form");
const input = document.getElementById("handle-input");
const listEl = document.getElementById("handle-list");
const emptyState = document.getElementById("empty-state");

async function getHandles() {
      const data = await chrome.storage.sync.get({ [STORAGE_KEY]: [] });
      return data[STORAGE_KEY];
}

async function saveHandles(handles) {
      await chrome.storage.sync.set({ [STORAGE_KEY]: handles });
}

function renderList(handles) {
      listEl.innerHTML = "";
      emptyState.hidden = handles.length > 0;

      handles.forEach((handle) => {
            const li = document.createElement("li");
            li.className = "handle-item";

            li.innerHTML = `
            <span class="handle-name">${handle}</span>
            <button class="remove-btn" title="Xóa ${handle}">✕</button>
        `;

            // Xóa handle
            li.querySelector(".remove-btn").addEventListener(
                  "click",
                  async () => {
                        let current = await getHandles();
                        current = current.filter(
                              (h) => h.toLowerCase() !== handle.toLowerCase(),
                        );

                        await saveHandles(current);
                        renderList(current);
                  },
            );

            listEl.appendChild(li);
      });
}

// Thêm handle
form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const value = input.value.trim();
      if (!value) return;

      const current = await getHandles();

      // Kiểm tra tồn tại (không phân biệt hoa thường)
      if (current.some((h) => h.toLowerCase() === value.toLowerCase())) {
            input.value = "";
            return;
      }

      const next = [...current, value];
      await saveHandles(next);

      renderList(next);
      input.value = "";
      input.focus();
});

// Khởi tạo
(async () => {
      const handles = await getHandles();
      renderList(handles);
})();
