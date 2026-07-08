// ============================================================
// payment.js — Logika Pembayaran dengan SweetAlert2
// ============================================================

let paymentState = {
    currentUser: null,
    products: [],
    tables: [],
    cart: [],
    callbacks: {
        onCartReset: null,
        onTablesUpdate: null
    }
};

function initPayment(user, products, tables, cart, callbacks) {
    paymentState.currentUser = user;
    paymentState.products = products;
    paymentState.tables = tables;
    paymentState.cart = cart;
    paymentState.callbacks = callbacks || {};
}

function updatePaymentCart(cart) {
    paymentState.cart = cart;
}

// ============================================================
// PROSES PEMBAYARAN DENGAN SWEETALERT2
// ============================================================
async function processPaymentWithSweetAlert(subtotal, tax, discount, total, method, tableId) {
    const { value: paid } = await Swal.fire({
        title: '💳 Konfirmasi Pembayaran',
        html: `
            <div style="text-align:left; font-size:14px; line-height:1.8;">
                <p><strong>Subtotal</strong> : Rp ${formatNumber(subtotal)}</p>
                <p><strong>Pajak 10%</strong> : Rp ${formatNumber(tax)}</p>
                <p><strong>Diskon</strong> : Rp ${formatNumber(discount)}</p>
                <hr style="margin:8px 0; border-color:#eee;">
                <p style="font-size:18px; font-weight:700; color:var(--primary-dark);">
                    <strong>Total</strong> : Rp ${formatNumber(total)}
                </p>
                <p><strong>Metode</strong> : ${method === 'cash' ? 'Tunai' : 'QRIS'}</p>
                <p><strong>Meja</strong> : ${document.getElementById('tableSelect')?.selectedOptions[0]?.text || '-'}</p>
                <hr style="margin:8px 0; border-color:#eee;">
                <label style="font-weight:600; display:block; margin-top:8px;">Jumlah Bayar</label>
                <input type="number" id="swal-payment-amount" class="swal2-input" 
                       value="${total}" step="1000" min="${total}" 
                       style="width:100%; padding:10px; border-radius:8px; border:1px solid #ccc; font-size:16px;">
                <div id="swal-change-display" style="font-weight:700; color:var(--primary); margin-top:6px;">
                    Kembalian: Rp 0
                </div>
            </div>
        `,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#2E7D32',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Ya, Bayar!',
        cancelButtonText: 'Batal',
        preConfirm: () => {
            const input = document.getElementById('swal-payment-amount');
            const amount = parseInt(input.value) || 0;
            if (amount < total) {
                Swal.showValidationMessage('Jumlah pembayaran kurang dari total!');
                return false;
            }
            return amount;
        },
        didOpen: () => {
            // Event listener untuk update kembalian real-time
            const input = document.getElementById('swal-payment-amount');
            const changeDisplay = document.getElementById('swal-change-display');
            if (input && changeDisplay) {
                input.addEventListener('input', function() {
                    const paid = parseInt(this.value) || 0;
                    const change = paid - total;
                    changeDisplay.textContent = `Kembalian: Rp ${change >= 0 ? formatNumber(change) : '0 (kurang)'}`;
                    changeDisplay.style.color = change >= 0 ? '#2E7D32' : '#D32F2F';
                });
            }
            // Fokus ke input
            setTimeout(() => input?.focus(), 300);
        }
    });

    if (!paid) return; // batal

    const change = paid - total;
    // Lanjutkan ke proses transaksi
    await executeTransaction(total, paid, change, method, tableId);
}

// ============================================================
// EKSEKUSI TRANSAKSI (sama seperti sebelumnya, tapi menggunakan state)
// ============================================================
async function executeTransaction(total, paid, change, method, tableId) {
    const confirmBtn = document.getElementById('confirmPaymentBtn'); // tidak dipakai, tapi amankan
    Swal.fire({
        title: 'Memproses pembayaran...',
        text: 'Mohon tunggu sebentar.',
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        const now = new Date();
        const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
        const { count, error: countError } = await supabaseClient
            .from('transactions')
            .select('id', { count: 'exact', head: true });
        if (countError) throw countError;
        const nextNum = (count || 0) + 1;
        const invoice = `INV-${dateStr}-${String(nextNum).padStart(4, '0')}`;

        // 1. Insert transaksi
        const insertData = {
            invoice_number: invoice,
            user_id: paymentState.currentUser.id,
            table_id: tableId,
            subtotal: paymentState.currentTransaction?.subtotal || 0,
            tax: paymentState.currentTransaction?.tax || 0,
            discount: paymentState.currentTransaction?.discount || 0,
            total: total,
            payment_method: method,
            payment_amount: paid,
            change_amount: change,
            status: 'paid',
            transaction_date: new Date().toISOString(),
        };
        const txResult = await insert('transactions', insertData);
        const txId = txResult[0].id;

        // 2. Detail & update stok
        for (const item of paymentState.cart) {
            await insert('transaction_details', {
                transaction_id: txId,
                product_id: item.product_id,
                quantity: item.quantity,
                price: item.price,
                subtotal: item.price * item.quantity,
            });

            const product = paymentState.products.find(p => p.id === item.product_id);
            if (product) {
                const oldStock = product.stock;
                const newStock = oldStock - item.quantity;
                await update('products', { id: item.product_id }, { stock: newStock });
                await insert('stock_histories', {
                    product_id: item.product_id,
                    stock_before: oldStock,
                    stock_after: newStock,
                    stock_in: 0,
                    stock_out: item.quantity,
                    note: `Penjualan ${item.quantity} unit via POS`,
                });
                product.stock = newStock;
            }
        }

        // 3. Update status meja
        await update('tables', { id: tableId }, { status: 'occupied' });

        // 4. Catat aktivitas
        await insert('activity_logs', {
            user_id: paymentState.currentUser.id,
            activity: 'Transaksi',
            description: `Membuat transaksi ${invoice}`,
        });

        Swal.close();

        // Siapkan data untuk receipt
        const txDataForReceipt = {
            invoice: invoice,
            total: total,
            paid: paid,
            change: change,
            method: method,
            items: paymentState.cart.map(item => ({
                product_name: item.product_name,
                quantity: item.quantity,
                price: item.price
            })),
            subtotal: paymentState.currentTransaction?.subtotal || 0,
            tax: paymentState.currentTransaction?.tax || 0,
            discount: paymentState.currentTransaction?.discount || 0,
            kasir: paymentState.currentUser.full_name,
            table: document.getElementById('tableSelect')?.selectedOptions[0]?.text || '-',
            date: new Date().toLocaleString('id-ID')
        };

        // Reset cart (dashboard akan mereset)
        if (typeof paymentState.callbacks.onCartReset === 'function') {
            paymentState.callbacks.onCartReset();
        }

        // Refresh meja
        const updatedTables = await query('tables', '*', { status: 'available' }, { column: 'table_number', ascending: true });
        if (typeof paymentState.callbacks.onTablesUpdate === 'function') {
            paymentState.callbacks.onTablesUpdate(updatedTables);
        }

        // Tampilkan receipt
        if (typeof showReceiptActions === 'function') {
            showReceiptActions(txDataForReceipt);
        } else {
            Swal.fire({
                title: '✅ Transaksi Berhasil!',
                html: `<p>Invoice: ${invoice}</p><p>Total: Rp ${formatNumber(total)}</p>`,
                icon: 'success',
                confirmButtonText: 'OK'
            });
        }

    } catch (e) {
        console.error('Error saat transaksi:', e);
        Swal.close();
        let errorMessage = e.message || 'Terjadi kesalahan saat memproses transaksi.';
        if (e.message && e.message.includes('duplicate key')) {
            errorMessage = 'Nomor invoice sudah digunakan. Silakan coba lagi.';
        }
        await Swal.fire({
            title: '❌ Transaksi Gagal',
            text: errorMessage,
            icon: 'error',
            confirmButtonColor: '#C62828',
            confirmButtonText: 'OK'
        });
    }
}

// ============================================================
// FUNGSI PEMBUKAAN MODAL (sekarang langsung panggil SweetAlert)
// ============================================================
function openPaymentModal(subtotal, tax, discount, total, method, tableId) {
    // Simpan transaksi sementara di state
    paymentState.currentTransaction = { subtotal, tax, discount, total, payment_method: method, table_id: tableId };
    // Panggil SweetAlert
    processPaymentWithSweetAlert(subtotal, tax, discount, total, method, tableId);
}