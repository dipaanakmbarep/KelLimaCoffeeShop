// =====================================================
// supabase-config.js — Inisialisasi Client Supabase
// =====================================================

const SUPABASE_URL = 'https://tqwgdlrqerkkjhtifrsu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRxd2dkbHJxZXJra2podGlmcnN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM0NDU5MjAsImV4cCI6MjA5OTAyMTkyMH0.WE3PoOwTtvmeBEYujQRwEA8LXhYisnppRDpgvH1psGI';

// Inisialisasi client Supabase
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Helper untuk query tabel dengan filter dan order
async function query(table, select = '*', filters = {}, order = null) {
    let q = supabaseClient.from(table).select(select);
    for (const [key, value] of Object.entries(filters)) {
        if (Array.isArray(value)) {
            q = q.in(key, value);
        } else if (typeof value === 'object') {
            if (value.operator === 'like') {
                q = q.like(key, value.value);
            } else if (value.operator === 'gte') {
                q = q.gte(key, value.value);
            } else if (value.operator === 'lte') {
                q = q.lte(key, value.value);
            } else {
                q = q[value.operator || 'eq'](key, value.value);
            }
        } else {
            q = q.eq(key, value);
        }
    }
    if (order) {
        q = q.order(order.column, { ascending: order.ascending !== false });
    }
    const { data, error } = await q;
    if (error) throw error;
    return data;
}

async function queryOne(table, select = '*', filters = {}) {
    const data = await query(table, select, filters);
    return data && data.length > 0 ? data[0] : null;
}

async function insert(table, payload) {
    const { data, error } = await supabaseClient.from(table).insert(payload).select();
    if (error) throw error;
    return data;
}

async function update(table, filters, payload) {
    let q = supabaseClient.from(table).update(payload);
    for (const [key, value] of Object.entries(filters)) {
        q = q.eq(key, value);
    }
    const { data, error } = await q.select();
    if (error) throw error;
    return data;
}

async function remove(table, filters) {
    let q = supabaseClient.from(table).delete();
    for (const [key, value] of Object.entries(filters)) {
        q = q.eq(key, value);
    }
    const { data, error } = await q.select();
    if (error) throw error;
    return data;
}