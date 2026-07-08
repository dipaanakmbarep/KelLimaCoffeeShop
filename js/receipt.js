// =============================================================
// receipt.js — Handle Struk: Print, PDF, WhatsApp
// =============================================================

// Pastikan formatNumber tersedia (fallback)
if (typeof formatNumber !== 'function') {
    window.formatNumber = function (n) {
        return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    };
}

/**
 * Tampilkan modal pilihan aksi setelah transaksi berhasil
 * @param {Object} tx - Data transaksi
 */
function showReceiptActions(tx) {
    const { invoice, total, paid, change, method, items, kasir, table, date } = tx;

    // Buat modal overlay jika belum ada
    let modal = document.getElementById('receiptModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'receiptModal';
        modal.className = 'modal-overlay';
        modal.innerHTML = `
            <div class="modal-box" style="max-width:560px; border-radius:20px;">
                <div class="modal-title" style="display:flex; align-items:center; gap:10px; font-size:20px; color:#2E7D32;">
                    <i class="fas fa-check-circle" style="font-size:28px;"></i> Pembayaran Berhasil
                </div>
                <div id="receiptPreview" style="background:#f9f6f2; padding:16px; border-radius:12px; font-family:monospace; font-size:13px; margin:12px 0; max-height:300px; overflow-y:auto; white-space:pre-wrap;"></div>
                <div style="display:flex; flex-wrap:wrap; gap:10px; justify-content:center; margin-top:16px;">
                    <button class="btn btn-primary" onclick="printReceipt()"><i class="fas fa-print"></i> Cetak</button>
                    <button class="btn btn-secondary" onclick="downloadReceiptPDF()"><i class="fas fa-file-pdf"></i> PDF</button>
                    <button class="btn btn-success" onclick="sendWhatsAppReceipt()"><i class="fab fa-whatsapp"></i> WhatsApp</button>
                    <button class="btn btn-secondary" onclick="closeReceiptModal()"><i class="fas fa-times"></i> Tutup</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.addEventListener('click', function(e) {
            if (e.target === this) closeReceiptModal();
        });
    }

    // Simpan data transaksi ke DOM untuk digunakan oleh tombol
    modal.dataset.invoice = invoice;
    modal.dataset.total = total;
    modal.dataset.paid = paid;
    modal.dataset.change = change;
    modal.dataset.method = method;
    modal.dataset.items = JSON.stringify(items);
    modal.dataset.kasir = kasir || '-';
    modal.dataset.table = table || '-';
    modal.dataset.date = date || new Date().toLocaleString('id-ID');

    // Generate preview struk
    const preview = document.getElementById('receiptPreview');
    preview.textContent = generateReceiptText(tx);

    // Pastikan modal receipt muncul di atas
    modal.style.display = 'flex';
    modal.classList.add('show');
    modal.removeAttribute('aria-hidden');
}

/**
 * Generate teks struk (untuk preview dan WhatsApp)
 */
function generateReceiptText(tx) {
    const { invoice, total, paid, change, method, items, kasir, table, date } = tx;
    const now = date || new Date().toLocaleString('id-ID');

    let text = '================================\n';
    text += '      ☕ CoffeeShop\n';
    text += '     Internal System\n';
    text += '================================\n';
    text += `Invoice : ${invoice}\n`;
    text += `Tanggal : ${now}\n`;
    text += `Kasir   : ${kasir || '-'}\n`;
    text += `Meja    : ${table || '-'}\n`;
    text += '--------------------------------\n';
    items.forEach(item => {
        text += `${item.quantity}x ${item.product_name.padEnd(20)} Rp ${formatNumber(item.price * item.quantity)}\n`;
    });
    text += '--------------------------------\n';
    text += `Subtotal   : Rp ${formatNumber(tx.subtotal || items.reduce((s,i) => s + i.price*i.quantity, 0))}\n`;
    text += `Pajak 10%  : Rp ${formatNumber(tx.tax || 0)}\n`;
    text += `Diskon     : Rp ${formatNumber(tx.discount || 0)}\n`;
    text += `Total      : Rp ${formatNumber(total)}\n`;
    text += `Bayar      : Rp ${formatNumber(paid)}\n`;
    text += `Kembalian  : Rp ${formatNumber(change)}\n`;
    text += `Metode     : ${method === 'cash' ? 'Tunai' : 'QRIS'}\n`;
    text += '================================\n';
    text += '    Terima kasih telah berkunjung\n';
    text += '================================\n';
    return text;
}

/**
 * Cetak struk (menggunakan window.print)
 */
function printReceipt() {
    const modal = document.getElementById('receiptModal');
    if (!modal) return;

    const invoice = modal.dataset.invoice;
    const total = Number(modal.dataset.total);
    const paid = Number(modal.dataset.paid);
    const change = Number(modal.dataset.change);
    const method = modal.dataset.method;
    const items = JSON.parse(modal.dataset.items);
    const kasir = modal.dataset.kasir;
    const table = modal.dataset.table;
    const date = modal.dataset.date;

    const tx = { invoice, total, paid, change, method, items, kasir, table, date };
    const text = generateReceiptText(tx);

    const win = window.open('', '_blank', 'width=400,height=600');
    win.document.write(`
        <html>
        <head>
            <title>Struk ${invoice}</title>
            <style>
                body { font-family: monospace; padding: 20px; white-space: pre-wrap; text-align: center; }
                .receipt { display: inline-block; text-align: left; }
                @media print { body { padding: 10px; } }
            </style>
        </head>
        <body>
            <div class="receipt">${text}</div>
            <script>
                window.onload = function() { window.print(); window.close(); };
            <\/script>
        </body>
        </html>
    `);
    win.document.close();
}

/**
 * Download PDF struk (menggunakan jsPDF)
 */
function downloadReceiptPDF() {
    const modal = document.getElementById('receiptModal');
    if (!modal) return;

    const invoice = modal.dataset.invoice;
    const total = Number(modal.dataset.total);
    const paid = Number(modal.dataset.paid);
    const change = Number(modal.dataset.change);
    const method = modal.dataset.method;
    const items = JSON.parse(modal.dataset.items);
    const kasir = modal.dataset.kasir;
    const table = modal.dataset.table;
    const date = modal.dataset.date;

    const tx = { invoice, total, paid, change, method, items, kasir, table, date };
    const text = generateReceiptText(tx);

    if (typeof window.jspdf === 'undefined') {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
        script.onload = () => {
            const { jsPDF } = window.jspdf;
            generatePDF(jsPDF, text, invoice);
        };
        document.head.appendChild(script);
        const autoTableScript = document.createElement('script');
        autoTableScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js';
        document.head.appendChild(autoTableScript);
    } else {
        const { jsPDF } = window.jspdf;
        generatePDF(jsPDF, text, invoice);
    }
}

function generatePDF(jsPDF, text, invoice) {
    const doc = new jsPDF('p', 'mm', 'a6');
    doc.setFontSize(10);
    doc.setFont('courier', 'normal');
    const lines = text.split('\n');
    let y = 10;
    lines.forEach(line => {
        doc.text(line, 10, y);
        y += 5;
        if (y > 140) { doc.addPage(); y = 10; }
    });
    doc.save(`Struk_${invoice}.pdf`);
    showToast('PDF berhasil diunduh', 'success');
}

/**
 * Kirim struk via WhatsApp
 */
function sendWhatsAppReceipt() {
    const modal = document.getElementById('receiptModal');
    if (!modal) return;

    const invoice = modal.dataset.invoice;
    const total = Number(modal.dataset.total);
    const paid = Number(modal.dataset.paid);
    const change = Number(modal.dataset.change);
    const method = modal.dataset.method;
    const items = JSON.parse(modal.dataset.items);
    const kasir = modal.dataset.kasir;
    const table = modal.dataset.table;
    const date = modal.dataset.date;

    const tx = { invoice, total, paid, change, method, items, kasir, table, date };
    const text = generateReceiptText(tx);
    const encoded = encodeURIComponent(text);
    const url = `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank');
}

function closeReceiptModal() {
    const modal = document.getElementById('receiptModal');
    if (modal) {
        modal.classList.remove('show');
        modal.style.display = 'none';
        modal.setAttribute('aria-hidden', 'true');
        document.body.focus();
    }
}