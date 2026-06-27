// =====================================================
// auth.js — Login, Logout, Proteksi Halaman, Activity Log
// =====================================================

const SESSION_KEY = 'coffeeshop_session';

// --- Session ---
function getSession() {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (raw) {
            const data = JSON.parse(raw);
            if (data && data.user) return data;
        }
    } catch (e) {}
    return null;
}

function setSession(user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user, timestamp: Date.now() }));
}

function clearSession() {
    localStorage.removeItem(SESSION_KEY);
}

function requireAuth(redirectTo = 'login.html') {
    const session = getSession();
    if (!session || !session.user) {
        window.location.href = redirectTo;
        return null;
    }
    return session.user;
}

function requireRole(role, redirectTo = 'login.html') {
    const user = requireAuth(redirectTo);
    if (user && user.role !== role) {
        if (user.role === 'admin') {
            window.location.href = 'dashboardadmin.html';
        } else {
            window.location.href = 'dashboardkasir.html';
        }
        return null;
    }
    return user;
}

// --- Login ---
async function login(username, password) {
    try {
        const user = await queryOne('users', '*', { username });
        if (!user) {
            return { success: false, message: 'Username tidak ditemukan' };
        }
        if (user.password !== password) {
            return { success: false, message: 'Password salah' };
        }
        const sessionUser = {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            role: user.role,
        };
        setSession(sessionUser);
        await logActivity(user.id, 'Login', 'User login');
        return { success: true, user: sessionUser };
    } catch (error) {
        console.error('Login error:', error);
        return { success: false, message: 'Terjadi kesalahan, coba lagi' };
    }
}

// --- Logout ---
async function logout() {
    const session = getSession();
    if (session && session.user) {
        await logActivity(session.user.id, 'Logout', 'User logout');
    }
    clearSession();
    window.location.href = 'login.html';
}

// --- Activity Log ---
async function logActivity(userId, activity, description) {
    try {
        await insert('activity_logs', {
            user_id: userId,
            activity: activity,
            description: description || '',
        });
    } catch (e) {
        console.warn('Gagal mencatat activity log:', e);
    }
}

// --- Toast Notification ---
function showToast(message, type = 'info') {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();

    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        info: 'fa-info-circle',
    };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i> ${message}`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

// --- Render Sidebar & Topbar ---
function renderLayout(user, currentPage) {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
        const role = user.role || 'kasir';
        const isAdmin = role === 'admin';
        const navItems = [
            { label: 'POS Kasir', icon: 'fa-cash-register', href: 'dashboardkasir.html', show: true },
            { label: 'Dashboard', icon: 'fa-chart-pie', href: 'dashboardadmin.html', show: isAdmin },
            { label: 'Manajemen Stok', icon: 'fa-boxes', href: 'stok.html', show: true },
            { label: 'Laporan Penjualan', icon: 'fa-file-invoice-dollar', href: 'penjualan.html', show: true },
            { label: 'Activity Log', icon: 'fa-history', href: 'history.html', show: isAdmin },
        ];

        // Gunakan logo gambar jika ada, fallback ke teks
        const logoHtml = `
            <img src="assets/logo.jpeg" alt="CoffeeShop Logo" style="height:40px; width:auto; border-radius:8px; object-fit:contain;" />
            <div>
                <h2 style="font-size:18px; font-weight:700; letter-spacing:-0.5px; margin:0;">CoffeeShop</h2>
                <small style="font-size:10px; opacity:0.7; display:block; font-weight:400;">Internal System</small>
            </div>
        `;

        sidebar.innerHTML = `
            <div class="sidebar-brand" style="display:flex; align-items:center; gap:12px; padding:20px 24px; border-bottom:1px solid rgba(255,255,255,0.08);">
                ${logoHtml}
            </div>
            <nav class="sidebar-nav">
                <div class="nav-label">Menu</div>
                ${navItems.filter(item => item.show).map(item => `
                    <a href="${item.href}" class="${currentPage === item.href ? 'active' : ''}">
                        <i class="fas ${item.icon}"></i> ${item.label}
                    </a>
                `).join('')}
            </nav>
            <div class="sidebar-footer">
                <div class="user-info">
                    <div class="user-avatar">${user.full_name.charAt(0).toUpperCase()}</div>
                    <div>
                        <div class="user-name">${user.full_name}</div>
                        <div class="user-role">${role === 'admin' ? 'Administrator' : 'Kasir'}</div>
                    </div>
                </div>
                <button class="btn-logout-sidebar" onclick="logout()">
                    <i class="fas fa-sign-out-alt"></i> Keluar
                </button>
            </div>
        `;
    }

    const topbar = document.getElementById('topbar');
    if (topbar) {
        const pageTitle = document.querySelector('.page-title')?.textContent || 'Dashboard';
        topbar.innerHTML = `
            <div class="topbar-left">
                <span class="menu-toggle" onclick="toggleSidebar()">
                    <i class="fas fa-bars"></i>
                </span>
                <h3 class="page-title">${pageTitle}</h3>
            </div>
            <div class="topbar-right">
                <span class="clock" id="topClock"></span>
                <div class="user-badge">
                    <i class="fas fa-user-circle"></i>
                    <span>${user.full_name}</span>
                </div>
                <button onclick="logout()" style="background:none; border:none; color:var(--text-light); font-size:18px; cursor:pointer;" title="Logout">
                    <i class="fas fa-sign-out-alt"></i>
                </button>
            </div>
        `;
        function updateClock() {
            const el = document.getElementById('topClock');
            if (el) {
                const now = new Date();
                el.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            }
        }
        updateClock();
        setInterval(updateClock, 1000);
    }
}

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
        sidebar.classList.toggle('open');
    }
}

document.addEventListener('click', function(e) {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.querySelector('.menu-toggle');
    if (window.innerWidth <= 768 && sidebar && sidebar.classList.contains('open')) {
        if (!sidebar.contains(e.target) && !toggle?.contains(e.target)) {
            sidebar.classList.remove('open');
        }
    }
});