const API = "https://oleksandr-dmytrovych-denisov--" + "mbc-mainnet-node-web.us-east.modal.run";

let wallets = JSON.parse(localStorage.getItem("mbc_wallets") || "[]");
if (!wallets.length) {
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, "0")).join("");
  wallets.push({ addr: "M" + rand.slice(0, 32), name: "" });
  localStorage.setItem("mbc_wallets", JSON.stringify(wallets));
}
let activeIndex = parseInt(localStorage.getItem("mbc_active_idx") || "0");
if (activeIndex >= wallets.length) activeIndex = 0;

let lang = localStorage.getItem("mbc_lang") || "ru";
const dict = {
  ru: { home: "Кошелёк", settings: "Настройки", mine: "Майнинг", send: "Отправить", history: "История транзакций" },
  uk: { home: "Гаманець", settings: "Налаштування", mine: "Майнінг", send: "Надіслати", history: "Історія транзакцій" },
  en: { home: "Wallet", settings: "Settings", mine: "Mining", send: "Send", history: "Transaction History" }
};

let mining = false;
let hashes = 0;
let walletBalances = {};

function initPin() {
  const savedPin = localStorage.getItem("mbc_pin");
  if (savedPin && savedPin.length === 4) {
    document.getElementById("pinScreen").style.display = "flex";
    document.getElementById("pinStatusText").innerText = "PIN-код включён (запрашивается при входе)";
  }
}

function checkPin() {
  const val = document.getElementById("pinInput").value;
  if (val === localStorage.getItem("mbc_pin")) {
    document.getElementById("pinScreen").style.display = "none";
  } else {
    alert("Неверный PIN-код");
  }
}

function savePin() {
  const val = document.getElementById("newPinInput").value.trim();
  if (!/^\d{4}$/.test(val)) return alert("Введите ровно 4 цифры");
  localStorage.setItem("mbc_pin", val);
  document.getElementById("newPinInput").value = "";
  document.getElementById("pinStatusText").innerText = "PIN-код включён";
  alert("PIN-код установлен!");
}

function disablePin() {
  localStorage.removeItem("mbc_pin");
  document.getElementById("pinStatusText").innerText = "PIN-код отключён";
  alert("PIN-код отключён!");
}

function cycleLang() {
  const order = ["ru", "uk", "en"];
  lang = order[(order.indexOf(lang) + 1) % order.length];
  localStorage.setItem("mbc_lang", lang);
  applyLang();
}

function applyLang() {
  const d = dict[lang] || dict.ru;
  document.getElementById("tHome").innerText = d.home;
  document.getElementById("tSettings").innerText = d.settings;
  document.getElementById("tMineBtn").innerText = d.mine;
  document.getElementById("tSendBtn").innerText = d.send;
  document.getElementById("tTxHistory").innerText = d.history;
}

function showScreen(name) {
  document.querySelectorAll(".screen").forEach(el => el.classList.remove("active"));
  document.getElementById("screen-" + name).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(el => el.classList.remove("active"));
  const navMap = { home: "navHome", mn: "navMn", stake: "navStake", settings: "navSettings" };
  if (navMap[name]) document.getElementById(navMap[name]).classList.add("active");
}

function renderWalletHeader() {
  const w = wallets[activeIndex];
  document.getElementById("displayAddr").innerText = w.name ? w.name : w.addr;
  const sel = document.getElementById("walletSelect");
  sel.innerHTML = "";
  wallets.forEach((item, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.text = item.name ? `${item.name} (${item.addr.slice(0, 10)}...)` : item.addr;
    if (idx === activeIndex) opt.selected = true;
    sel.appendChild(opt);
  });
}

function copyCurrentAddr() {
  const w = wallets[activeIndex];
  navigator.clipboard.writeText(w.addr);
  alert("Адрес скопирован: " + w.addr);
}

function switchWallet(idx) {
  activeIndex = parseInt(idx);
  localStorage.setItem("mbc_active_idx", activeIndex);
  renderWalletHeader();
  refreshAll();
}

function renameCurrentWallet() {
  const newName = document.getElementById("renameInput").value.trim();
  wallets[activeIndex].name = newName;
  localStorage.setItem("mbc_wallets", JSON.stringify(wallets));
  document.getElementById("renameInput").value = "";
  renderWalletHeader();
  alert(newName ? "Адрес переименован в: " + newName : "Имя адреса очищено");
}

function createNewAddress() {
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, "0")).join("");
  const newAddr = "M" + rand.slice(0, 32);
  const label = prompt("Введите имя для нового адреса (например, MN-1 или Стейкинг) или оставьте пустым:") || "";
  wallets.push({ addr: newAddr, name: label.trim() });
  activeIndex = wallets.length - 1;
  localStorage.setItem("mbc_wallets", JSON.stringify(wallets));
  localStorage.setItem("mbc_active_idx", activeIndex);
  renderWalletHeader();
  refreshAll();
}

function importAddressPrompt() {
  const inp = prompt("Вставьте адрес MBC (для входа в премайн вставьте Mcabe6ada71482e523b9d8693d3eb54403):");
  if (!inp || !inp.trim().startsWith("M")) return alert("Неверный формат адреса");
  const clean = inp.trim();
  const existing = wallets.findIndex(w => w.addr === clean);
  if (existing >= 0) {
    activeIndex = existing;
  } else {
    const label = prompt("Имя для этого адреса (необязательно):") || "";
    wallets.push({ addr: clean, name: label.trim() });
    activeIndex = wallets.length - 1;
    localStorage.setItem("mbc_wallets", JSON.stringify(wallets));
  }
  localStorage.setItem("mbc_active_idx", activeIndex);
  renderWalletHeader();
  refreshAll();
}

async function refreshAll() {
  try {
    let totalAll = 0;
    let totalMN = 0;
    let totalStake = 0;
    let currentData = null;

    for (let i = 0; i < wallets.length; i++) {
      const res = await fetch(API + "/balance/" + wallets[i].addr);
      const d = await res.json();
      walletBalances[wallets[i].addr] = d;
      totalAll += d.balance;
      if (d.masternode && d.masternode.status === "active") totalMN++;
      totalStake += d.stake.mature_amount;
      if (i === activeIndex) currentData = d;
    }

    document.getElementById("totalBalance").innerText = totalAll.toFixed(4) + " MBC";
    document.getElementById("subSummary").innerText = `На этом адресе: ${currentData.balance.toFixed(4)} MBC (свободно: ${currentData.available.toFixed(4)}) | MN: ${totalMN} | Stake: ${totalStake}`;

    const mn = currentData.masternode;
    if (mn && mn.locked) {
      document.getElementById("mnLockBtn").innerText = "🔒";
      document.getElementById("mnStartBtn").style.display = "none";
      if (mn.status === "active") {
        document.getElementById("mnStateTitle").innerText = "Статус: АКТИВНА (1000 MBC заморожены)";
        document.getElementById("mnConfText").innerText = "Нажмите на замок 🔒 справа, чтобы остановить MN и разморозить 1000 MBC";
      } else {
        document.getElementById("mnStateTitle").innerText = `Ожидание подтверждений: ${mn.confirmations} из ${mn.required_confirmations}`;
        document.getElementById("mnConfText").innerText = "Мастернода запустится автоматически на 7-м подтверждении";
      }
    } else {
      document.getElementById("mnLockBtn").innerText = "🔓";
      document.getElementById("mnStartBtn").style.display = "block";
      document.getElementById("mnStateTitle").innerText = "Статус: Не запущена";
      document.getElementById("mnConfText").innerText = `Доступно на адресе: ${currentData.available.toFixed(2)} / 1000 MBC`;
    }

    document.getElementById("stakeSummary").innerText = `Созрело: ${currentData.stake.mature_amount} MBC (${currentData.stake.mature_splits} из ${currentData.stake.total_splits} долей)`;
    const splitsEl = document.getElementById("stakeSplitsList");
    splitsEl.innerHTML = "";
    currentData.stake.splits.forEach(u => {
      const row = document.createElement("div");
      row.className = "utxo-row";
      row.innerHTML = `<span>Доля: <b>${u.amount} MBC</b></span><span>${u.mature ? "✅ Активна (" + u.confirmations + " подтв.)" : "⏳ " + u.confirmations + "/" + currentData.stake.required_confirmations + " подтв."}</span>`;
      splitsEl.appendChild(row);
    });

    const txEl = document.getElementById("txList");
    txEl.innerHTML = "";
    if (!currentData.transactions.length) {
      txEl.innerHTML = "<div class='sub-stat'>Транзакций пока нет</div>";
    } else {
      currentData.transactions.forEach(t => {
        const div = document.createElement("div");
        div.className = "tx-item";
        div.innerText = `${t.from.slice(0, 14)}... → ${t.to.slice(0, 14)}...: ${t.amount} MBC`;
        txEl.appendChild(div);
      });
    }

    const netRes = await fetch(API + "/");
    const net = await netRes.json();
    document.getElementById("netStat").innerText = `Блоков: ${net.height} | Эмиссия: ${net.circulating_supply} MBC | MN в сети: ${net.active_masternodes}`;
  } catch (e) {
    document.getElementById("netStat").innerText = "Ошибка сети: " + e.message;
  }
}

async function sendCoins(isStake) {
  const from = wallets[activeIndex].addr;
  const to = document.getElementById(isStake ? "stakeToAddr" : "toAddr").value.trim();
  const amount = parseFloat(document.getElementById(isStake ? "stakeAmount" : "sendAmount").value);
  if (!to || !amount) return alert("Заполни адрес и сумму");

  const res = await fetch(API + "/transfer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, amount, is_stake: isStake })
  });
  const data = await res.json();
  if (data.status === "ok") {
    alert(isStake ? "Отправлено в стейкинг долями по 50 MBC!" : "Перевод выполнен!");
    document.getElementById(isStake ? "stakeAmount" : "sendAmount").value = "";
    refreshAll();
  } else {
    alert("Ошибка: " + data.message);
  }
}

async function startMN() {
  const addr = wallets[activeIndex].addr;
  const res = await fetch(API + "/masternode/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: addr })
  });
  const data = await res.json();
  alert(data.message);
  refreshAll();
}

async function toggleMasternodeLock() {
  const addr = wallets[activeIndex].addr;
  const cur = walletBalances[addr];
  if (!cur || !cur.masternode || !cur.masternode.locked) return;
  if (confirm("Открыть замок 🔓? Мастернода остановится, а 1000 MBC снова станут доступны для перевода.")) {
    const res = await fetch(API + "/masternode/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: addr })
    });
    const data = await res.json();
    alert(data.message);
    refreshAll();
  }
}

function switchMineMode() {
  const mode = document.getElementById("mineMode").value;
  document.getElementById("soloBlock").style.display = mode === "solo" ? "block" : "none";
  document.getElementById("poolBlock").style.display = mode === "pool" ? "block" : "none";
}

async function sha256(str) {
  const buf = new TextEncoder().encode(str);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function mineLoop() {
  while (mining) {
    try {
      const minerAddr = wallets[activeIndex].addr;
      const res = await fetch(API + "/mining/work");
      const work = await res.json();
      let nonce = Math.floor(Math.random() * 1000000);
      const batch = parseInt(document.getElementById("batchSize").value);
      let found = false;

      while (mining && !found) {
        for (let i = 0; i < batch; i++) {
          const h = await sha256("" + work.index + work.prev_hash + minerAddr + nonce);
          hashes++;
          if (h.startsWith(work.difficulty_prefix)) {
            await fetch(API + "/mining/submit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ miner: minerAddr, nonce: nonce })
            });
            found = true;
            refreshAll();
            break;
          }
          nonce++;
        }
        await new Promise(r => setTimeout(r, 10));
      }
    } catch (e) {
      await new Promise(r => setTimeout(r, 2000));
    }
  }
}

function toggleMining() {
  mining = !mining;
  const btn = document.getElementById("mineBtn");
  if (mining) {
    btn.innerText = "Остановить соло-майнинг";
    btn.className = "btn-red";
    mineLoop();
  } else {
    btn.innerText = "Начать соло-майнинг";
    btn.className = "btn-green";
    document.getElementById("minerStat").innerText = "Статус: остановлен | Скорость: 0 H/s";
  }
}

setInterval(() => {
  if (mining) {
    document.getElementById("minerStat").innerText = "Статус: майнит... | Скорость: " + hashes + " H/s";
    hashes = 0;
  }
}, 1000);

initPin();
applyLang();
renderWalletHeader();
refreshAll();
setInterval(refreshAll, 5000);
