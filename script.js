
// ======================================
// KAIKEEP データ管理
// ======================================

const STORAGE_KEY = "kaikeep-v2";

function createId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

let stores = [
    { id: createId(), name: "スーパー", productIds: [] },
    { id: createId(), name: "ドラッグストア", productIds: [] },
    { id: createId(), name: "100円ショップ", productIds: [] }
];

let products = [];
let activeStoreId = stores[0].id;
let currentFilter = "all";

// 以前のデータがあれば移行する
function loadData() {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
        try {
            const data = JSON.parse(saved);

            if (Array.isArray(data.stores) && Array.isArray(data.products)) {
                stores = data.stores;
                products = data.products;
                activeStoreId = data.activeStoreId || stores[0]?.id;
                return;
            }
        } catch (error) {
            console.error("保存データを読み込めませんでした", error);
        }
    }

    // 第2弾までの旧商品データを引き継ぐ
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
                        favorite: false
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
        activeStoreId
    }));
}

// ======================================
// HTML要素
// ======================================

const storeList = document.getElementById("storeList");
const storeForm = document.getElementById("storeForm");
const storeInput = document.getElementById("storeInput");
const cancelStore = document.getElementById("cancelStore");
const deleteStoreButton = document.getElementById("deleteStore");

const productForm = document.getElementById("productForm");
const productInput = document.getElementById("productInput");
const productList = document.getElementById("productList");

const favoriteList = document.getElementById("favoriteList");
const catalogList = document.getElementById("catalogList");

const emptyState = document.getElementById("emptyState");
const remainingCount = document.getElementById("remainingCount");
const completedCount = document.getElementById("completedCount");
const totalCount = document.getElementById("totalCount");
const clearCompleted = document.getElementById("clearCompleted");
const filterButtons = document.querySelectorAll(".filter");

// ======================================
// 共通処理
// ======================================

function getActiveStore() {
    return stores.find(store => store.id === activeStoreId);
}

function getProduct(productId) {
    return products.find(product => product.id === productId);
}

function normalizeName(name) {
    return name.trim().toLocaleLowerCase();
}

function cleanUnusedProducts() {
    const usedIds = new Set(stores.flatMap(store => store.productIds));

    // 店舗で使われていなくても、お気に入りなら残す
    products = products.filter(product =>
        usedIds.has(product.id) || product.favorite
    );
}

function addProductToStore(product, store = getActiveStore()) {
    if (!store || store.productIds.includes(product.id)) {
        return false;
    }

    store.productIds.push(product.id);
    saveData();
    renderAll();

    return true;
}

// ======================================
// アプリ内確認ダイアログ
// ======================================

function showConfirmDialog(message, notice = false) {
    return new Promise(resolve => {
        const style = document.createElement("style");

        style.textContent = `
            .kaikeep-dialog {
                width: min(380px, calc(100% - 40px));
                padding: 28px;
                border: none;
                border-radius: 20px;
                background: #ffffff;
                color: #222222;
                box-shadow: 0 20px 60px rgba(0,0,0,0.2);
                text-align: left;
            }

            .kaikeep-dialog::backdrop {
                background: rgba(0,0,0,0.55);
                backdrop-filter: blur(4px);
            }

            .dialog-icon {
                width: 48px;
                height: 48px;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 14px;
                background: #fff0ed;
                color: #e05252;
                font-size: 23px;
                margin-bottom: 18px;
            }

            .dialog-title {
                font-size: 19px;
                font-weight: 700;
                margin-bottom: 10px;
            }

            .dialog-message {
                font-size: 14px;
                line-height: 1.8;
                color: #777777;
                margin: 0 0 25px;
                overflow-wrap: anywhere;
            }

            .dialog-buttons {
                display: flex;
                gap: 10px;
            }

            .dialog-buttons button {
                flex: 1;
                padding: 13px 10px;
                border: none;
                border-radius: 11px;
                font-size: 14px;
                font-weight: 700;
                cursor: pointer;
            }

            .dialog-cancel {
                background: #f0f1f3;
                color: #444444;
            }

            .dialog-confirm {
                background: #e05252;
                color: #ffffff;
            }

            .dialog-buttons button:active {
                transform: scale(0.97);
            }
        `;

        if (!document.getElementById("kaikeepDialogStyle")) {
            style.id = "kaikeepDialogStyle";
            document.head.appendChild(style);
        }

        const dialog = document.createElement("dialog");
        dialog.className = "kaikeep-dialog";

        const title = document.createElement("div");
        title.className = "dialog-title";
        title.textContent = notice ? "お知らせ" : "削除の確認";

        const text = document.createElement("p");
        text.className = "dialog-message";
        text.textContent = message;

        const buttons = document.createElement("div");
        buttons.className = "dialog-buttons";

        const cancel = document.createElement("button");
        cancel.className = "dialog-cancel";
        cancel.textContent = "キャンセル";

        const confirmButton = document.createElement("button");
        confirmButton.className = "dialog-confirm";
        confirmButton.textContent = notice ? "OK" : "削除する";

        if (notice) {
            cancel.style.display = "none";
            confirmButton.style.background = "#555555";
        }

        cancel.addEventListener("click", () => {
            dialog.close("cancel");
        });

        confirmButton.addEventListener("click", () => {
            dialog.close("confirm");
        });

        dialog.addEventListener("cancel", event => {
            event.preventDefault();
            dialog.close("cancel");
        });

        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue === "confirm");
            dialog.remove();
        });

        buttons.appendChild(cancel);
        buttons.appendChild(confirmButton);

        dialog.appendChild(title);
        dialog.appendChild(text);
        dialog.appendChild(buttons);

        document.body.appendChild(dialog);
        dialog.showModal();
    });
}

// ======================================
// 店舗管理
// ======================================


function renderStores() {
    storeList.innerHTML = "";

    stores.forEach(store => {
        const button = document.createElement("button");
        button.className = "store-button";

        const remaining = store.productIds.filter(id => {
            const product = getProduct(id);
            return product && !product.completed;
        }).length;

        const name = document.createElement("span");
        name.textContent = store.name;
        button.appendChild(name);

        if (remaining > 0) {
            button.classList.add("has-remaining");

            const count = document.createElement("span");
            count.className = "store-count";
            count.textContent = `未購入 ${remaining}`;
            button.appendChild(count);
        }

        if (store.id === activeStoreId) {
            button.classList.add("active");
        }

        button.addEventListener("click", () => {
            activeStoreId = store.id;
            currentFilter = "all";
            saveData();
            renderAll();

            document.getElementById("favoriteSection").scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        });

        storeList.appendChild(button);
    });
}


storeForm.addEventListener("submit", event => {
    event.preventDefault();

    const name = storeInput.value.trim();

    // 空欄なら何も追加しない
    if (!name) {
        return;
    }

    const duplicated = stores.some(
        store => normalizeName(store.name) === normalizeName(name)
    );

    if (duplicated) {
        alert("同じ名前の店舗がすでにあります");
        return;
    }

    const newStore = {
        id: createId(),
        name,
        productIds: []
    };

    stores.push(newStore);
    activeStoreId = newStore.id;
    currentFilter = "all";

    storeInput.value = "";
    saveData();
    renderAll();
});

cancelStore.addEventListener("click", () => {
    storeInput.value = "";
    storeInput.blur();
});

deleteStoreButton.addEventListener("click", async () => {
    const store = getActiveStore();

    if (!store) return;

    if (stores.length <= 1) {
        alert("最後の店舗は削除できません");
        return;
    }

    if (!await showConfirmDialog(`「${store.name}」を削除しますか？`)) {
    return;
}

    stores = stores.filter(item => item.id !== store.id);
    activeStoreId = stores[0].id;

    cleanUnusedProducts();
    saveData();
    renderAll();
});

// ======================================
// 商品管理
// ======================================

productForm.addEventListener("submit", event => {
    event.preventDefault();

    const name = productInput.value.trim();

    if (!name) return;

    const existingProduct = products.find(
        product => normalizeName(product.name) === normalizeName(name)
    );

    if (existingProduct) {
        const added = addProductToStore(existingProduct);

        if (!added) {
            alert("この商品はすでにこの店舗に登録されています");
        }

        productInput.value = "";
        return;
    }

    const newProduct = {
        id: createId(),
        name,
        completed: false,
        favorite: false
    };

    products.push(newProduct);
    getActiveStore().productIds.push(newProduct.id);

    productInput.value = "";
    saveData();
    renderAll();
});

async function removeProductFromStore(productId) {
    const store = getActiveStore();
    const product = getProduct(productId);

    if (!store || !product) return;

    const confirmed = await showConfirmDialog(
        `「${product.name}」をこの店舗のリストから外しますか？`
    );

    if (!confirmed) return;

    store.productIds = store.productIds.filter(id => id !== productId);

    cleanUnusedProducts();

    saveData();
    renderAll();
}

function toggleCompleted(productId, checked) {
    const product = getProduct(productId);

    if (!product) return;

    // 商品マスタの状態を変えるので、全店舗に反映される
    product.completed = checked;

    saveData();
    renderAll();
}


function toggleFavorite(productId) {
    const product = getProduct(productId);

    if (!product) return;

    product.favorite = !product.favorite;

    // お気に入り解除後、どの店舗にもない商品なら削除
    cleanUnusedProducts();

    saveData();
    renderAll();
}


// ======================================
// よく買うもの
// ======================================


function renderFavorites() {
    favoriteList.innerHTML = "";

    const favorites = products.filter(product => product.favorite);

    if (favorites.length === 0) {
        favoriteList.innerHTML =
            '<span class="mini-empty">商品リストの「★」から登録できます</span>';
        return;
    }

    favorites.forEach(product => {
        const wrapper = document.createElement("div");
        wrapper.className = "favorite-item";

        const button = document.createElement("button");
        button.className = "shortcut-button";
        button.textContent = "＋ " + product.name;

        const alreadyAdded = getActiveStore().productIds.includes(product.id);

        if (alreadyAdded) {
            button.disabled = true;
            button.textContent = "✓ " + product.name;
        }

        button.addEventListener("click", () => {
            addProductToStore(product);
        });

        const removeButton = document.createElement("button");
        removeButton.className = "favorite-remove";
        removeButton.textContent = "★";
        removeButton.title = "よく買うものから解除";

        removeButton.addEventListener("click", () => {
            toggleFavorite(product.id);
        });

        wrapper.appendChild(button);
        wrapper.appendChild(removeButton);
        favoriteList.appendChild(wrapper);
    });
}


// ======================================
// 登録済み商品から追加
// ======================================

function renderCatalog() {
    catalogList.innerHTML = "";

    const store = getActiveStore();

    const availableProducts = products.filter(
        product => !store.productIds.includes(product.id)
    );

    if (availableProducts.length === 0) {
        catalogList.innerHTML =
            '<span class="mini-empty">追加できる商品はありません</span>';
        return;
    }

    availableProducts.forEach(product => {
        const button = document.createElement("button");
        button.className = "catalog-button";
        button.textContent = "＋ " + product.name;

        button.addEventListener("click", () => {
            addProductToStore(product);
        });

        catalogList.appendChild(button);
    });
}

// ======================================
// 買い物リスト表示
// ======================================

function renderProducts() {
    const store = getActiveStore();

    if (!store) return;

    productList.innerHTML = "";

    const storeProducts = store.productIds
        .map(id => getProduct(id))
        .filter(Boolean);

    let filteredProducts = storeProducts;

    if (currentFilter === "active") {
        filteredProducts = storeProducts.filter(product => !product.completed);
    }

    if (currentFilter === "completed") {
        filteredProducts = storeProducts.filter(product => product.completed);
    }

    filteredProducts.forEach(product => {
        const item = document.createElement("li");
        item.className = "product-item";

        if (product.completed) {
            item.classList.add("completed");
        }

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "product-check";
        checkbox.checked = product.completed;

        checkbox.addEventListener("change", () => {
            toggleCompleted(product.id, checkbox.checked);
        });

        const name = document.createElement("span");
        name.className = "product-name";
        name.textContent = product.name;

        const favoriteButton = document.createElement("button");
        favoriteButton.className = "favorite-toggle";
        favoriteButton.textContent = product.favorite ? "★" : "☆";

        if (product.favorite) {
            favoriteButton.classList.add("on");
        }

        favoriteButton.title = "よく買うものに登録";
        favoriteButton.addEventListener("click", () => {
            toggleFavorite(product.id);
        });

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-button";
        deleteButton.textContent = "外す";
        deleteButton.title = "この店舗のリストから外す";

        deleteButton.addEventListener("click", () => {
            removeProductFromStore(product.id);
        });

        item.appendChild(checkbox);
        item.appendChild(name);
        item.appendChild(favoriteButton);
        item.appendChild(deleteButton);

        productList.appendChild(item);
    });

    const completed = storeProducts.filter(product => product.completed).length;
    const remaining = storeProducts.length - completed;

    remainingCount.textContent = remaining;
    completedCount.textContent = completed;
    totalCount.textContent = storeProducts.length;

    emptyState.style.display =
        filteredProducts.length === 0 ? "block" : "none";
}

// ======================================
// フィルター
// ======================================

filterButtons.forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;

        filterButtons.forEach(item => item.classList.remove("active"));
        button.classList.add("active");

        renderProducts();
    });
});

// ======================================
// 購入済み商品をまとめて削除
// ======================================

clearCompleted.addEventListener("click", async () => {
    const store = getActiveStore();

    if (!store) return;

    const completedIds = store.productIds.filter(id => {
        const product = getProduct(id);
        return product && product.completed;
    });

    if (completedIds.length === 0) {
    await showConfirmDialog("購入済みの商品はありません", true);
    return;
    }

    if (!await showConfirmDialog("この店舗の購入済み商品をリストから外しますか？")) {
    return;
}

    store.productIds = store.productIds.filter(id => {
        const product = getProduct(id);
        return product && !product.completed;
    });

    cleanUnusedProducts();
    saveData();
    renderAll();
});

// ======================================
// 画面全体を更新
// ======================================

function renderAll() {
    const store = getActiveStore();

    if (!store) return;

    document.getElementById("currentStoreName").textContent = store.name;
    document.getElementById("selectedStoreName").textContent = store.name;

    renderStores();
    renderFavorites();
    renderCatalog();
    renderProducts();

    filterButtons.forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.filter === currentFilter
        );
    });
}

// ======================================
// 起動
// ======================================

loadData();
renderAll();

// PWAのService Workerを登録
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./service-worker.js")
            .catch((error) => {
                console.error("Service Worker registration failed:", error);
            });
    });
}