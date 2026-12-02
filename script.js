//---------------------------------
// バージョン履歴

const VERSION_HISTORY = [
    {
        version: "0.0.1",
        date: "2026/11/27",
        changes: [
            "ListShareをリリース",
        ]
    },
    {
        version: "1.0.0",
        date: "2026/11/28",
        changes: [
            "ListShareからCategolに名称変更",
            "店舗ごとを削除し、分類での変更へ",
            "バージョン履歴の表示機能を追加",
        ]
    },
    {
        version: "1.0.1",
        date: "2026/11/29",
        changes: [
            "お気に入りにした商品を削除するとよく買うものからも消えてしまう問題の修正",
            "商品の編集で個数を変更できない問題の修正",
        ]
    },
    {
        version: "1.2.0",
        date: "2026/11/29",
        changes: [
            "設定画面の追加",
            "バックアップ・復元機能の追加",
            "フィルターの追加",
        ]
    },
    {
        version: "1.2.1",
        date: "2026/12/2",
        changes: [
            "フィードバック機能の追加"
        ]
    },
];

// バージョン履歴
//---------------------------------
// ListShare データ管理


const STORAGE_KEY = "kaikeep-v2";
let CATEGORIES = ["食品", "日用品", "その他"];

function createId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

let stores = [{ id: createId(), name: "買い物リスト", productIds: [] }];
let products = [];
let favorites = [];
let activeStoreId = stores[0].id;
let currentFilter = "all";
let currentCategory = "all";

function loadData() {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
        try {
            const data = JSON.parse(saved);
            if (Array.isArray(data.stores) && Array.isArray(data.products)) {
                products = data.products;
                favorites = Array.isArray(data.favorites)
    ? data.favorites
    : data.products
        .filter(product => product.favorite)
        .map(product => ({
            name: product.name,
            quantity: product.quantity || 1,
            category: product.category || "食品"
        }));
                if (Array.isArray(data.categories)) {
                    CATEGORIES = [...new Set(["食品", "日用品", ...data.categories.filter(name => typeof name === "string" && name.trim())])];
                }
                const allIds = [...new Set(data.stores.flatMap(store => store.productIds || []))];
                stores = [{ id: createId(), name: "買い物リスト", productIds: allIds }];
                products.forEach(product => {
                    if (!Number.isFinite(Number(product.quantity)) || Number(product.quantity) < 1) {
                        product.quantity = 1;
                    }
                    if (typeof product.category !== "string" || !product.category.trim()) product.category = "食品";
                    if (!CATEGORIES.includes(product.category)) CATEGORIES.push(product.category);
                    if (typeof product.completed !== "boolean") product.completed = false;
                    if (typeof product.favorite !== "boolean") product.favorite = false;
                });
                activeStoreId = stores[0].id;
                saveData();
                return;
            }
        } catch (error) {
            console.error("保存データを読み込めませんでした", error);
        }
    }

    // 旧形式のデータが残っている場合も引き継ぐ
    const oldData = localStorage.getItem("kaikeep-products");
    if (oldData) {
        try {
            const oldProducts = JSON.parse(oldData);
            if (Array.isArray(oldProducts)) {
                oldProducts.forEach(oldProduct => {
                    const product = {
                        id: createId(),
                        name: oldProduct.name,
                        completed: Boolean(oldProduct.completed),
                        favorite: false,
                        quantity: 1,
                        category: "食品"
                    };
                    products.push(product);
                    stores[0].productIds.push(product.id);
                });
            }
        } catch (error) {
            console.error("旧データを移行できませんでした", error);
        }
    }
    activeStoreId = stores[0].id;
    saveData();
}

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
    stores,
    products,
    favorites,
    activeStoreId,
    categories: CATEGORIES
}));
}

// ======================================
// HTML要素
// ======================================
const categoryList = document.getElementById("categoryList");
const productForm = document.getElementById("productForm");
const productInput = document.getElementById("productInput");
const productCategory = document.getElementById("productCategory");
const productQuantity = document.getElementById("productQuantity");
const addCategoryButton = document.getElementById("addCategoryButton");
const categoryForm = document.getElementById("categoryForm");
const categoryInput = document.getElementById("categoryInput");
const cancelCategory = document.getElementById("cancelCategory");
const productList = document.getElementById("productList");
const favoriteList = document.getElementById("favoriteList");
const emptyState = document.getElementById("emptyState");
const clearCompleted = document.getElementById("clearCompleted");
const filterButtons = document.querySelectorAll(".filter");

function getActiveStore() { return stores[0]; }
function getProduct(id) { return products.find(product => product.id === id); }
function normalizeName(name) { return name.trim().toLocaleLowerCase(); }

function showDialog(message, title = "確認", confirmText = "OK", showCancel = false) {
    return new Promise(resolve => {
        const dialog = document.createElement("dialog");
        dialog.className = "kaikeep-dialog";
        const heading = document.createElement("div");
        heading.className = "dialog-title";
        heading.textContent = title;
        const text = document.createElement("p");
        text.className = "dialog-message";
        text.textContent = message;
        const buttons = document.createElement("div");
        buttons.className = "dialog-buttons";
        if (showCancel) {
            const cancel = document.createElement("button");
            cancel.className = "dialog-cancel";
            cancel.textContent = "キャンセル";
            cancel.addEventListener("click", () => dialog.close("cancel"));
            buttons.appendChild(cancel);
        }
        const ok = document.createElement("button");
        ok.className = "dialog-confirm";
        ok.textContent = confirmText;
        ok.addEventListener("click", () => dialog.close("confirm"));
        buttons.appendChild(ok);
        dialog.append(heading, text, buttons);
        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue === "confirm");
            dialog.remove();
        });
        document.body.appendChild(dialog);
        dialog.showModal();
    });
}

function showEditDialog(product) {
    return new Promise(resolve => {
        const dialog = document.createElement("dialog");
        dialog.className = "kaikeep-dialog";

        const heading = document.createElement("div");
        heading.className = "dialog-title";
        heading.textContent = "商品を編集";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.maxLength = 60;
        nameInput.value = product.name;
        nameInput.className = "dialog-input";
        nameInput.placeholder = "商品名";

        const quantityInput = document.createElement("input");
        quantityInput.type = "number";
        quantityInput.min = "1";
        quantityInput.max = "999";
        quantityInput.step = "1";
        quantityInput.value = product.quantity || 1;
        quantityInput.className = "dialog-input";
        quantityInput.setAttribute("aria-label", "個数");
        quantityInput.placeholder = "個数";

        const categorySelect = document.createElement("select");
        categorySelect.className = "dialog-input";

        CATEGORIES.forEach(category => {
            const option = document.createElement("option");
            option.value = category;
            option.textContent = category;
            categorySelect.appendChild(option);
        });

        categorySelect.value = product.category || "食品";

        const buttons = document.createElement("div");
        buttons.className = "dialog-buttons";

        const cancel = document.createElement("button");
        cancel.className = "dialog-cancel";
        cancel.textContent = "キャンセル";
        cancel.addEventListener("click", () => dialog.close("cancel"));

        const save = document.createElement("button");
        save.className = "dialog-confirm";
        save.textContent = "保存";

        save.addEventListener("click", () => {
            const name = nameInput.value.trim();
            const quantity = Number(quantityInput.value);

            if (!name) {
                nameInput.focus();
                return;
            }

            if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
                quantityInput.focus();
                return;
            }

            product.name = name;
            product.quantity = quantity;
            product.category = categorySelect.value;

            dialog.close("save");
        });

        buttons.append(cancel, save);
        dialog.append(heading, nameInput, quantityInput, categorySelect, buttons);

        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue === "save");
            dialog.remove();
        });

        document.body.appendChild(dialog);
        dialog.showModal();
        nameInput.focus();
        nameInput.select();
    });
}

function showAddCategoryDialog() {
    return new Promise(resolve => {
        const dialog = document.createElement("dialog");
        dialog.className = "kaikeep-dialog";

        const heading = document.createElement("div");
        heading.className = "dialog-title";
        heading.textContent = "分類を追加";

        const input = document.createElement("input");
        input.type = "text";
        input.maxLength = 20;
        input.placeholder = "新しい分類名";
        input.className = "dialog-input";

        const buttons = document.createElement("div");
        buttons.className = "dialog-buttons";

        const cancel = document.createElement("button");
        cancel.className = "dialog-cancel";
        cancel.textContent = "キャンセル";
        cancel.addEventListener("click", () => dialog.close("cancel"));

        const save = document.createElement("button");
        save.className = "dialog-confirm";
        save.textContent = "追加";

        save.addEventListener("click", () => {
            const name = input.value.trim();

            if (!name || name === "all" || CATEGORIES.includes(name)) {
                input.focus();
                return;
            }

            dialog.returnValue = "save";
            dialog.close("save");
        });

        buttons.append(cancel, save);
        dialog.append(heading, input, buttons);

        dialog.addEventListener("close", () => {
            const name = dialog.returnValue === "save"
                ? input.value.trim()
                : null;

            dialog.remove();
            resolve(name);
        });

        document.body.appendChild(dialog);
        dialog.showModal();
        input.focus();
    });
}

// ======================================
// 分類切り替え
// ======================================

function renderCategories() {
    categoryList.innerHTML = "";
    categoryMenuButton.textContent =
    (currentCategory === "all" ? "すべて" : currentCategory) + " ▼";

["all", ...CATEGORIES].forEach(category => {
    const wrapper = document.createElement("div");
    wrapper.className = "category-item";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "store-button category-button";
    button.dataset.category = category;
    button.textContent = category === "all" ? "すべて" : category;
    button.classList.toggle("active", category === currentCategory);

    wrapper.appendChild(button);

    // 追加した分類だけ削除ボタンを表示
    if (!["all", "食品", "日用品", "その他"].includes(category)) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "category-delete-button";
        deleteButton.textContent = "×";
        deleteButton.title = `${category}を削除`;

        deleteButton.addEventListener("click", async () => {
        const confirmed = await showDialog(
        `「${category}」を削除しますか？\nこの分類の商品は「その他」に移動します。`,
        "分類を削除",
        "削除",
        true
        );

            if (!confirmed) return;

            // 分類を削除
            CATEGORIES = CATEGORIES.filter(item => item !== category);

            // 削除した分類の商品を「その他」に移動
            const fallbackCategory = CATEGORIES.includes("その他")
                ? "その他"
                : CATEGORIES[0];

            // 削除した分類の商品をその他に移動
            products.forEach(product => {
         if (product.category === category) {
            product.category = "その他";
        }
    });

            if (currentCategory === category) {
                currentCategory = "all";
            }

            saveData();
            renderAll();
        });

        wrapper.appendChild(deleteButton);
    }

    categoryList.appendChild(wrapper);
});

    productCategory.innerHTML = "";

    CATEGORIES.forEach(category => {
        const option = document.createElement("option");
        option.value = category;
        option.textContent = category;
        productCategory.appendChild(option);
    });
}

    //分類メニューの開閉

const categoryMenuButton = document.getElementById("categoryMenuButton");
const categoryPanel = document.querySelector(".category-panel");

// 分類メニューの開閉
categoryMenuButton.addEventListener("click", (event) => {
    event.stopPropagation();
    categoryPanel.classList.toggle("open");
});

// メニュー内をクリックしても閉じない
categoryPanel.addEventListener("click", (event) => {
    event.stopPropagation();
});

// メニュー外をクリックしたら閉じる
document.addEventListener("click", () => {
    categoryPanel.classList.remove("open");
});

categoryList.addEventListener("click", event => {
    const button = event.target.closest(".category-button");
    if (!button) return;

    currentCategory = button.dataset.category;
    currentFilter = "all";

    categoryMenuButton.textContent =
        (currentCategory === "all" ? "すべて" : currentCategory) + " ▼";

    categoryPanel.classList.remove("open");


    renderAll();
});


addCategoryButton.addEventListener("click", async () => {
    const name = await showAddCategoryDialog();

    if (!name) return;

    CATEGORIES.push(name);
    currentCategory = name;

    saveData();
    renderAll();
});
cancelCategory.addEventListener("click", () => {
    categoryForm.reset();
    categoryForm.hidden = true;
});
categoryForm.addEventListener("submit", event => {
    event.preventDefault();

    const name = categoryInput.value.trim();

    if (!name || name === "all" || CATEGORIES.includes(name)) return;

    CATEGORIES.push(name);
    currentCategory = name;

    categoryForm.reset();
    categoryForm.hidden = true;
    addCategoryButton.style.visibility = "visible";

    saveData();
    renderAll();
});

// ======================================
// 商品追加・編集
// ======================================
productForm.addEventListener("submit", event => {
    event.preventDefault();
    const name = productInput.value.trim();
    const quantity = Math.max(1, Math.min(999, Number(productQuantity.value) || 1));
    if (!name) return;

    const existingProduct = products.find(product => normalizeName(product.name) === normalizeName(name));
    if (existingProduct) {
        showDialog("同じ名前の商品がすでに登録されています。商品一覧から個数や分類を変更できます。", "登録済みの商品");
        return;
    }

    const newProduct = {
        id: createId(), name, completed: false, favorite: false,
        quantity, category: productCategory.value
    };
    products.push(newProduct);
    getActiveStore().productIds.push(newProduct.id);
    productInput.value = "";
    productQuantity.value = "1";
    currentCategory = newProduct.category;
    currentFilter = "all";
    saveData();
    renderAll();
});

async function editProduct(product) {
    if (await showEditDialog(product)) {
        saveData();
        renderAll();
    }
}


async function removeProduct(productId) {
    const product = getProduct(productId);
    if (!product) return;

    const confirmDelete = localStorage.getItem("confirmProductDelete") !== "false";

    if (confirmDelete) {
        if (!await showDialog(
            `「${product.name}」を削除しますか？`,
            "削除の確認",
            "削除する",
            true
        )) return;
    }

    getActiveStore().productIds = getActiveStore().productIds.filter(id => id !== productId);
    products = products.filter(item => item.id !== productId);
    saveData();
    renderAll();
}


function toggleCompleted(productId, checked) {
    const product = getProduct(productId);
    if (!product) return;
    product.completed = checked;
    saveData();
    renderAll();
}

function toggleFavorite(productId) {
    const product = getProduct(productId);
    if (!product) return;

    const index = favorites.findIndex(item => item.name === product.name);

    if (index !== -1) {
        // お気に入り解除
        favorites.splice(index, 1);
        product.favorite = false;
    } else {
        // お気に入り登録
        favorites.push({
            name: product.name,
            quantity: product.quantity || 1,
            category: product.category || "食品"
        });
        product.favorite = true;
    }

    saveData();
    renderAll();
}

// ======================================
// よく買うもの
// ======================================
function renderFavorites() {
    favoriteList.innerHTML = "";

    if (favorites.length === 0) {
        favoriteList.innerHTML = '<span class="mini-empty">商品リストの「★」から登録できます</span>';
        return;
    }

    favorites.forEach(favorite => {
        const wrapper = document.createElement("div");
        wrapper.className = "favorite-item";

        const button = document.createElement("button");
        button.className = "shortcut-button";
        button.textContent = `${favorite.name} ×${favorite.quantity || 1}`;

        // お気に入りから商品を再追加
        button.addEventListener("click", () => {
            const store = getActiveStore();
            if (!store) return;

            const exists = products.some(product =>
                store.productIds.includes(product.id) &&
                product.name === favorite.name
            );

            if (exists) return;

            const product = {
                id: createId(),
                name: favorite.name,
                quantity: favorite.quantity || 1,
                category: favorite.category || "食品",
                completed: false,
                favorite: true
            };

            products.push(product);
            store.productIds.push(product.id);

            saveData();
            renderAll();
        });

        const removeButton = document.createElement("button");
        removeButton.className = "favorite-remove";
        removeButton.textContent = "★";
        removeButton.title = "お気に入りから解除";

        removeButton.addEventListener("click", () => {
            favorites = favorites.filter(item => item.name !== favorite.name);

            products.forEach(product => {
                if (product.name === favorite.name) {
                    product.favorite = false;
                }
            });

            saveData();
            renderAll();
        });

        wrapper.append(button, removeButton);
        favoriteList.appendChild(wrapper);
    });
}

// ======================================
// 商品リスト表示
// ======================================
function renderProducts() {
    productList.innerHTML = "";
    const allProducts = getActiveStore().productIds.map(getProduct).filter(Boolean);
    let filtered = allProducts;
    if (currentCategory !== "all") filtered = filtered.filter(product => product.category === currentCategory);
    if (currentFilter === "active") filtered = filtered.filter(product => !product.completed);
    if (currentFilter === "completed") filtered = filtered.filter(product => product.completed);


    // 並び替え
    const sortOrder = localStorage.getItem("sortOrder") || "added";
    const favoritePriority = localStorage.getItem("favoritePriority") === "true";

    filtered.sort((a, b) => {
        // お気に入りを優先
        if (favoritePriority && a.favorite !== b.favorite) {
            return a.favorite ? -1 : 1;
        }

        // あいうえお順
        if (sortOrder === "name") {
            return a.name.localeCompare(b.name, "ja");
        }

        // 追加順
        return 0;
    });


    filtered.forEach(product => {
        const item = document.createElement("li");
        item.className = "product-item";
        if (product.completed) item.classList.add("completed");

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "product-check";
        checkbox.checked = product.completed;
        checkbox.setAttribute("aria-label", `${product.name}を購入済みにする`);
        checkbox.addEventListener("change", () => toggleCompleted(product.id, checkbox.checked));

        const name = document.createElement("span");
        name.className = "product-name";
        name.textContent = product.name;
        name.style.cursor = "pointer";
        name.addEventListener("click", () => {
        toggleCompleted(product.id, !product.completed);
        });

        const quantity = document.createElement("span");
        quantity.className = "product-quantity";
        quantity.textContent = `× ${product.quantity || 1}`;

        const editButton = document.createElement("button");
        editButton.className = "edit-button";
        editButton.textContent = "編集";
        editButton.addEventListener("click", () => editProduct(product));

        const favoriteButton = document.createElement("button");
        favoriteButton.className = "favorite-toggle";
        favoriteButton.textContent = product.favorite ? "★" : "☆";
        if (product.favorite) favoriteButton.classList.add("on");
        favoriteButton.title = "よく買うものに登録";
        favoriteButton.addEventListener("click", () => toggleFavorite(product.id));

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-button";
        deleteButton.textContent = "削除";
        deleteButton.addEventListener("click", () => removeProduct(product.id));

        item.append(checkbox, name, quantity, editButton, favoriteButton, deleteButton);
        productList.appendChild(item);
    });

    emptyState.style.display = filtered.length === 0 ? "block" : "none";
}

filterButtons.forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;
        renderAll();
    });
});

clearCompleted.addEventListener("click", async () => {
    const completed = products.filter(product => product.completed);
    if (completed.length === 0) {
        await showDialog("購入済みの商品はありません", "お知らせ");
        return;
    }
    if (!await showDialog("購入済みの商品をすべて削除しますか？", "削除の確認", "削除する", true)) return;
    const ids = new Set(completed.map(product => product.id));
    getActiveStore().productIds = getActiveStore().productIds.filter(id => !ids.has(id));
    products = products.filter(product => !ids.has(product.id));
    saveData();
    renderAll();
});

function renderAll() {
    document.getElementById("currentStoreName").textContent = currentCategory === "all" ? "買い物リスト" : `${currentCategory}リスト`;
    renderCategories();
    renderFavorites();
    renderProducts();
    filterButtons.forEach(button => button.classList.toggle("active", button.dataset.filter === currentFilter));
}

loadData();
renderAll();

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./service-worker.js").catch(error => {
            console.error("Service Worker registration failed:", error);
        });
    });
}

// 画面切り替え機能

const settingsToggle = document.getElementById("settingsToggle");
const settingsPanel = document.getElementById("settingsPanel");
const settingsBack = document.getElementById("settingsBack");
const productPage = document.getElementById("productPage");

const pageIds = [
    "productPage",
    "settingsPanel",
    "dataPage",
    "behaviorPage",
    "aboutPage",
    "updatePage"
];

function showPage(pageId) {
    pageIds.forEach(id => {
        const page = document.getElementById(id);
        if (page) {
            page.hidden = id !== pageId;
        }
    });

    if (settingsToggle) {
        settingsToggle.hidden = pageId !== "productPage";
    }

    window.scrollTo(0, 0);
}

// 設定画面を開く
if (settingsToggle) {
    settingsToggle.addEventListener("click", () => {
        showPage("settingsPanel");
    });
}

// 商品リストに戻る
if (settingsBack) {
    settingsBack.addEventListener("click", () => {
        showPage("productPage");
    });
}

// 設定項目を開く
document.querySelectorAll(".settings-menu-item").forEach(button => {
    button.addEventListener("click", () => {
        const targetPage = button.dataset.page;

        if (pageIds.includes(targetPage)) {
            showPage(targetPage);
        }
    });
});

// 各設定画面から設定一覧に戻る
document.querySelectorAll(".back-button[data-back]").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.back);
    });
});

// アプリのバージョン表示
const appVersion = document.getElementById("appVersion");

if (appVersion && VERSION_HISTORY.length > 0) {
    appVersion.textContent =
        "Ver. " + VERSION_HISTORY[VERSION_HISTORY.length - 1].version;
}

// アップデート情報の表示
const versionHistory = document.getElementById("versionHistory");

if (versionHistory) {
    versionHistory.innerHTML = VERSION_HISTORY.map(item => `
        <div class="version-item">
            <h3>Ver. ${item.version}</h3>
            <p>${item.date}</p>
            <ul>
                ${item.changes.map(change => `<li>${change}</li>`).join("")}
            </ul>
        </div>
    `).join("");
}

// バックアップ機能

const backupButton = document.getElementById("backupButton");

if (backupButton) {
    backupButton.addEventListener("click", () => {
        const backupData = {
            stores,
            products,
            favorites,
            activeStoreId,
            categories: CATEGORIES,
            backupDate: new Date().toISOString(),
            app: "Categol"
        };

        const blob = new Blob(
            [JSON.stringify(backupData, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        const date = new Date().toISOString().slice(0, 10);

        link.href = url;
        link.download = `Categol-backup-${date}.json`;
        link.click();

        URL.revokeObjectURL(url);
    });
}// データ復元機能

const restoreButton = document.getElementById("restoreButton");
const restoreFile = document.getElementById("restoreFile");

if (restoreButton && restoreFile) {
    restoreButton.addEventListener("click", () => {
        restoreFile.click();
    });

    restoreFile.addEventListener("change", async () => {
        const file = restoreFile.files[0];

        if (!file) return;

        try {
            const text = await file.text();
            const data = JSON.parse(text);

            // バックアップデータの確認
            if (
                !Array.isArray(data.stores) ||
                !Array.isArray(data.products) ||
                !Array.isArray(data.favorites) ||
                !Array.isArray(data.categories)
            ) {
                throw new Error("バックアップデータの形式が正しくありません");
            }

            const confirmed = await showDialog(
                "現在のデータはすべてバックアップの内容に置き換わります。よろしいですか？",
                "データの復元",
                "復元する",
                true
            );

            if (!confirmed) return;

            stores = data.stores;
            products = data.products;
            favorites = data.favorites;
            activeStoreId = data.activeStoreId;
            CATEGORIES = data.categories;

            saveData();
            renderAll();

            await showDialog(
                "データを復元しました。",
                "復元完了",
                "OK",
                false
            );

        } catch (error) {
            console.error(error);

            await showDialog(
                "バックアップファイルを読み込めませんでした。",
                "復元エラー",
                "OK",
                false
            );
        } finally {
            restoreFile.value = "";
        }
    });
}


// 商品削除確認設定

const confirmProductDelete = document.getElementById("confirmProductDelete");

// 保存済みの設定を読み込む
if (confirmProductDelete) {
    confirmProductDelete.checked =
        localStorage.getItem("confirmProductDelete") !== "false";

    // 設定変更時に保存
    confirmProductDelete.addEventListener("change", () => {
        localStorage.setItem(
            "confirmProductDelete",
            confirmProductDelete.checked
        );
    });
}


// フィルターメニューの開閉

const sortFilterToggle = document.getElementById("sortFilterToggle");
const sortFilterMenu = document.getElementById("sortFilterMenu");
const sortFilterArrow = document.getElementById("sortFilterArrow");

if (sortFilterToggle && sortFilterMenu) {
    sortFilterToggle.addEventListener("click", () => {
        const isHidden = sortFilterMenu.hidden;

        sortFilterMenu.hidden = !isHidden;

        if (sortFilterArrow) {
            sortFilterArrow.textContent = isHidden ? "⌃" : "⌄";
        }
    });
}

// お気に入り優先表示

const favoritePriorityToggle = document.getElementById("favoritePriority");

if (favoritePriorityToggle) {
    favoritePriorityToggle.checked =
        localStorage.getItem("favoritePriority") === "true";

    favoritePriorityToggle.addEventListener("change", () => {
        localStorage.setItem(
            "favoritePriority",
            favoritePriorityToggle.checked
        );

        renderProducts();
    });
}

// メニューの外側をクリックしたら閉じる
document.addEventListener("click", (event) => {
    if (
        sortFilterMenu &&
        !sortFilterMenu.hidden &&
        !event.target.closest(".sort-filter")
    ) {
        sortFilterMenu.hidden = true;

        if (sortFilterArrow) {
            sortFilterArrow.textContent = "⌄";
        }
    }
});

// 並び順の選択

const sortOptions = document.querySelectorAll(".sort-option[data-sort]");

function updateSortSelection() {
    const currentSortOrder = localStorage.getItem("sortOrder") || "added";

    sortOptions.forEach(button => {
        const check = button.querySelector(".sort-check");

        if (check) {
            check.textContent =
                button.dataset.sort === currentSortOrder ? "✓" : "";
        }

        button.classList.toggle(
            "selected",
            button.dataset.sort === currentSortOrder
        );
    });
}

updateSortSelection();

sortOptions.forEach(button => {
    button.addEventListener("click", () => {
        localStorage.setItem("sortOrder", button.dataset.sort);
        updateSortSelection();
        renderProducts();
    });
});

// フィードバックフォーム
const feedbackButton = document.getElementById("feedbackButton");

if (feedbackButton) {
    feedbackButton.addEventListener("click", () => {
        window.open(
            "https://docs.google.com/forms/d/e/1FAIpQLScMpVv3GtIUNoRWCZqRJuTPRyO2l-glIv2NYPMsg2cHescHcw/viewform?usp=dialog",
            "_blank"
        );
    });
}