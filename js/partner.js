/**
 * partner.js
 * Vehicle Owner Partner Registration, Login, and Portal
 */

const Partner = {
    storageKey: 'mathalee_partner_session',
    localDbKey: 'mathalee_partners_local',
    currentPartner: null,
    partnersList: [],
    vehicles: [],

    escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    getLocalDB() {
        try {
            return JSON.parse(localStorage.getItem(this.localDbKey)) || { partners: [], vehicles: [] };
        } catch {
            return { partners: [], vehicles: [] };
        }
    },

    saveLocalDB(db) {
        localStorage.setItem(this.localDbKey, JSON.stringify(db));
    },

    generateUUID() {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return crypto.randomUUID();
        }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
    },

    // ─── Auth Modal Controls ──────────────────────────────────────────────────
    openAuthModal(tab = 'login') {
        const modal = document.getElementById('partner-modal');
        if (!modal) return;
        this.switchTab(tab);
        modal.classList.add('open');
        document.body.style.overflow = 'hidden';
        setTimeout(() => {
            const firstInput = tab === 'signup'
                ? document.getElementById('partner-signup-name')
                : document.getElementById('partner-login-email');
            if (firstInput) firstInput.focus();
        }, 250);
    },

    closeAuthModal() {
        const modal = document.getElementById('partner-modal');
        if (!modal) return;
        modal.classList.remove('open');
        document.body.style.overflow = '';
        this.clearAuthMessages();
        const loginForm = document.getElementById('partner-login-form');
        const signupForm = document.getElementById('partner-signup-form');
        if (loginForm) loginForm.reset();
        if (signupForm) signupForm.reset();
    },

    switchTab(tab) {
        const loginTabBtn = document.getElementById('partner-tab-login');
        const signupTabBtn = document.getElementById('partner-tab-signup');
        const loginForm = document.getElementById('partner-login-form');
        const signupForm = document.getElementById('partner-signup-form');
        const title = document.getElementById('partner-modal-title');
        const subtitle = document.getElementById('partner-modal-subtitle');

        this.clearAuthMessages();

        if (tab === 'signup') {
            loginTabBtn?.classList.remove('active');
            signupTabBtn?.classList.add('active');
            if (loginForm) loginForm.style.display = 'none';
            if (signupForm) signupForm.style.display = 'block';
            if (title) title.textContent = 'Vehicle Owner Sign Up';
            if (subtitle) subtitle.textContent = 'Register as a Mathalee partner and list your vehicles';
        } else {
            signupTabBtn?.classList.remove('active');
            loginTabBtn?.classList.add('active');
            if (signupForm) signupForm.style.display = 'none';
            if (loginForm) loginForm.style.display = 'block';
            if (title) title.textContent = 'Partner Login';
            if (subtitle) subtitle.textContent = 'Sign in to manage your registered vehicles';
        }
    },

    clearAuthMessages() {
        const err = document.getElementById('partner-auth-error');
        const ok = document.getElementById('partner-auth-success');
        if (err) { err.style.display = 'none'; err.textContent = ''; }
        if (ok) { ok.style.display = 'none'; ok.textContent = ''; }
    },

    showAuthError(msg) {
        const err = document.getElementById('partner-auth-error');
        const ok = document.getElementById('partner-auth-success');
        if (ok) ok.style.display = 'none';
        if (err) {
            err.textContent = msg;
            err.style.display = 'block';
        }
    },

    showAuthSuccess(msg) {
        const err = document.getElementById('partner-auth-error');
        const ok = document.getElementById('partner-auth-success');
        if (err) err.style.display = 'none';
        if (ok) {
            ok.textContent = msg;
            ok.style.display = 'block';
        }
    },

    togglePassword(inputId) {
        const input = document.getElementById(inputId);
        if (input) input.type = input.type === 'password' ? 'text' : 'password';
    },

    // ─── Sign Up (Vehicle Owner Registration) ─────────────────────────────────
    async handleSignup(e) {
        e.preventDefault();
        this.clearAuthMessages();

        const btn = document.getElementById('partner-signup-btn');
        const fullName = document.getElementById('partner-signup-name').value.trim();
        const phone = document.getElementById('partner-signup-phone').value.trim();
        const email = document.getElementById('partner-signup-email').value.trim().toLowerCase();
        const city = document.getElementById('partner-signup-city').value.trim();
        const nicOrReg = document.getElementById('partner-signup-nic').value.trim();
        const password = document.getElementById('partner-signup-password').value;

        const plate = document.getElementById('partner-signup-plate').value.trim().toUpperCase();
        const vehicleType = document.getElementById('partner-signup-vtype').value;
        const vehicleMakeModel = document.getElementById('partner-signup-make').value.trim();

        if (!fullName || !phone || !email || !password) {
            this.showAuthError('Please fill in all required owner fields.');
            return;
        }
        if (password.length < 6) {
            this.showAuthError('Password must be at least 6 characters.');
            return;
        }

        btn.classList.add('loading');
        btn.disabled = true;

        const partnerId = this.generateUUID();
        const initialVehicle = plate ? {
            partner_id: partnerId,
            plate_number: plate,
            vehicle_type: vehicleType || '14.5 ft Lorry',
            make: vehicleMakeModel || null,
            model: null,
            year: null,
            capacity_kg: null,
            status: 'pending'
        } : null;

        try {
            if (Store && Store.supabase) {
                const { data, error } = await Store.supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: {
                            full_name: fullName,
                            phone,
                            city,
                            nic_or_reg: nicOrReg,
                            role: 'partner'
                        }
                    }
                });

                if (error) {
                    if (error.message && error.message.toLowerCase().includes('rate limit')) {
                        return this.completeLocalSignup({ partnerId, fullName, phone, email, city, nicOrReg, password, initialVehicle, btn });
                    }
                    throw new Error(error.message);
                }

                const userId = data?.user?.id;
                if (userId) {
                    const partnerRow = {
                        id: partnerId,
                        user_id: userId,
                        full_name: fullName,
                        email,
                        phone,
                        city: city || null,
                        nic_or_reg: nicOrReg || null,
                        status: 'pending'
                    };

                    const { error: insertErr } = await Store.supabase.from('partners').insert([partnerRow]);
                    if (insertErr) {
                        console.error('[Partner] Profile insert failed:', insertErr.message);
                    } else if (initialVehicle) {
                        const { error: vehErr } = await Store.supabase.from('partner_vehicles').insert([initialVehicle]);
                        if (vehErr) console.error('[Partner] Initial vehicle insert failed:', vehErr.message);
                    }

                    // If Supabase returned an active session immediately (email confirmation disabled)
                    if (data.session) {
                        this.setSession({ ...partnerRow, authMode: 'supabase' });
                        btn.classList.remove('loading');
                        btn.disabled = false;
                        this.closeAuthModal();
                        await this.openPortal();
                        return;
                    }

                    // Email confirmation required
                    btn.classList.remove('loading');
                    btn.disabled = false;
                    document.getElementById('partner-signup-form').reset();
                    this.showAuthSuccess(
                        'Partner account created! Please check your email to verify your account, then sign in.'
                    );
                    return;
                }
            }

            // Fallback to localStorage if Supabase is not available
            this.completeLocalSignup({ partnerId, fullName, phone, email, city, nicOrReg, password, initialVehicle, btn });
        } catch (err) {
            this.showAuthError(err.message || 'Registration failed. Please try again.');
            btn.classList.remove('loading');
            btn.disabled = false;
        }
    },

    async completeLocalSignup({ partnerId, fullName, phone, email, city, nicOrReg, password, initialVehicle, btn }) {
        const db = this.getLocalDB();
        if (db.partners.find(p => p.email === email)) {
            this.showAuthError('An account with this email already exists. Please sign in.');
            btn.classList.remove('loading');
            btn.disabled = false;
            return;
        }

        const partner = {
            id: partnerId,
            full_name: fullName,
            email,
            phone,
            city,
            nic_or_reg: nicOrReg,
            password,
            status: 'pending',
            created_at: new Date().toISOString(),
            authMode: 'local'
        };
        db.partners.push(partner);

        if (initialVehicle) {
            db.vehicles.push({
                id: Date.now(),
                ...initialVehicle,
                created_at: new Date().toISOString()
            });
        }
        this.saveLocalDB(db);

        this.setSession(partner);
        btn.classList.remove('loading');
        btn.disabled = false;
        this.closeAuthModal();
        await this.openPortal();
    },

    // ─── Sign In ──────────────────────────────────────────────────────────────
    async handleLogin(e) {
        e.preventDefault();
        this.clearAuthMessages();

        const btn = document.getElementById('partner-login-btn');
        const email = document.getElementById('partner-login-email').value.trim().toLowerCase();
        const password = document.getElementById('partner-login-password').value;

        if (!email || !password) {
            this.showAuthError('Please enter your email and password.');
            return;
        }

        btn.classList.add('loading');
        btn.disabled = true;

        try {
            if (Store && Store.supabase) {
                const { data, error } = await Store.supabase.auth.signInWithPassword({ email, password });

                if (!error && data?.user) {
                    let { data: partnerRow, error: fetchErr } = await Store.supabase
                        .from('partners')
                        .select('*')
                        .eq('user_id', data.user.id)
                        .maybeSingle();

                    // Auto-create partner profile from auth metadata if missing
                    if (!partnerRow && !fetchErr) {
                        const meta = data.user.user_metadata || {};
                        const newPartner = {
                            id: this.generateUUID(),
                            user_id: data.user.id,
                            full_name: meta.full_name || email.split('@')[0],
                            email: data.user.email || email,
                            phone: meta.phone || '—',
                            city: meta.city || null,
                            nic_or_reg: meta.nic_or_reg || null,
                            status: 'pending'
                        };
                        const { data: created } = await Store.supabase
                            .from('partners')
                            .insert([newPartner])
                            .select()
                            .single();
                        partnerRow = created || newPartner;
                    }

                    if (partnerRow) {
                        const isAdmin = data.user.app_metadata?.role === 'partner_admin';
                        this.setSession({ ...partnerRow, isAdmin, authMode: 'supabase' });
                        btn.classList.remove('loading');
                        btn.disabled = false;
                        this.closeAuthModal();
                        await this.openPortal();
                        return;
                    }
                }

                if (error && error.message && error.message.toLowerCase().includes('email not confirmed')) {
                    throw new Error('Please verify your email address first before signing in.');
                }
            }

            // Local fallback lookup
            const db = this.getLocalDB();
            const localPartner = db.partners.find(p => p.email === email && p.password === password);
            if (localPartner) {
                this.setSession({ ...localPartner, authMode: 'local' });
                btn.classList.remove('loading');
                btn.disabled = false;
                this.closeAuthModal();
                await this.openPortal();
                return;
            }

            throw new Error('Invalid email or password.');
        } catch (err) {
            this.showAuthError(err.message || 'Sign in failed.');
            btn.classList.remove('loading');
            btn.disabled = false;
        }
    },

    // ─── Session Management ───────────────────────────────────────────────────
    setSession(partner) {
        const safePartner = { ...partner };
        delete safePartner.password;
        this.currentPartner = safePartner;
        localStorage.setItem(this.storageKey, JSON.stringify(safePartner));
    },

    isAuthenticated() {
        if (this.currentPartner) return true;
        try {
            const saved = localStorage.getItem(this.storageKey);
            if (saved) {
                this.currentPartner = JSON.parse(saved);
                return true;
            }
        } catch {
            return false;
        }
        return false;
    },

    async restoreSession() {
        if (!this.isAuthenticated()) return false;

        // Refresh Supabase session if using Supabase auth
        if (this.currentPartner.authMode === 'supabase' && Store && Store.supabase) {
            const { data } = await Store.supabase.auth.getSession();
            if (!data?.session) {
                this.currentPartner = null;
                localStorage.removeItem(this.storageKey);
                return false;
            }
        }
        await this.openPortal();
        return true;
    },

    async logout() {
        if (this.currentPartner?.authMode === 'supabase' && Store && Store.supabase) {
            try {
                await Store.supabase.auth.signOut();
            } catch (err) {
                console.warn('[Partner] Sign out error:', err);
            }
        }
        this.currentPartner = null;
        this.vehicles = [];
        localStorage.removeItem(this.storageKey);
        window.location.reload();
    },

    // ─── Partners & Vehicles Data ─────────────────────────────────────────────
    async fetchAllPartners() {
        if (!this.currentPartner?.isAdmin) return [];
        if (this.currentPartner.authMode === 'supabase' && Store && Store.supabase) {
            const { data, error } = await Store.supabase
                .from('partners')
                .select('*')
                .order('created_at', { ascending: false });
            if (!error && data) {
                this.partnersList = data;
                return data;
            }
            console.error('[Partner] Failed to fetch partners:', error?.message);
        }
        return [];
    },

    async fetchVehicles() {
        if (!this.currentPartner) return [];

        if (this.currentPartner.authMode === 'supabase' && Store && Store.supabase) {
            let query = Store.supabase
                .from('partner_vehicles')
                .select('*')
                .order('created_at', { ascending: false });

            if (!this.currentPartner.isAdmin) {
                query = query.eq('partner_id', this.currentPartner.id);
            }

            const { data, error } = await query;

            if (!error && data) {
                this.vehicles = data;
                return data;
            }
            console.error('[Partner] Failed to fetch vehicles:', error?.message);
        }

        const db = this.getLocalDB();
        this.vehicles = db.vehicles
            .filter(v => this.currentPartner.isAdmin || v.partner_id === this.currentPartner.id)
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        return this.vehicles;
    },

    async updatePartnerStatus(partnerId, status) {
        if (!this.currentPartner?.isAdmin || !Store?.supabase) return;
        const { error } = await Store.supabase
            .from('partners')
            .update({ status })
            .eq('id', partnerId);
        if (error) {
            alert('Could not update partner status: ' + error.message);
            return;
        }
        await this.renderPortalContent();
    },

    async updateVehicleStatus(vehicleId, status) {
        if (!this.currentPartner?.isAdmin || !Store?.supabase) return;
        const { error } = await Store.supabase
            .from('partner_vehicles')
            .update({ status })
            .eq('id', vehicleId);
        if (error) {
            alert('Could not update vehicle status: ' + error.message);
            return;
        }
        await this.renderPortalContent();
    },

    async handleAddVehicle(e) {
        e.preventDefault();
        if (!this.currentPartner) return;

        const form = e.target;
        const fd = new FormData(form);
        const btn = document.getElementById('partner-add-vehicle-btn');
        btn.disabled = true;

        const vehicle = {
            partner_id: this.currentPartner.id,
            plate_number: (fd.get('plate_number') || '').trim().toUpperCase(),
            vehicle_type: fd.get('vehicle_type') || '14.5 ft Lorry',
            make: (fd.get('make') || '').trim() || null,
            model: (fd.get('model') || '').trim() || null,
            year: fd.get('year') ? parseInt(fd.get('year'), 10) : null,
            capacity_kg: fd.get('capacity_kg') ? parseInt(fd.get('capacity_kg'), 10) : null,
            insurance_expiry: fd.get('insurance_expiry') || null,
            license_expiry: fd.get('license_expiry') || null,
            notes: (fd.get('notes') || '').trim() || null,
            status: 'pending'
        };

        try {
            if (this.currentPartner.authMode === 'supabase' && Store && Store.supabase) {
                const { error } = await Store.supabase.from('partner_vehicles').insert([vehicle]);
                if (error) throw new Error(error.message);
            } else {
                const db = this.getLocalDB();
                db.vehicles.push({ id: Date.now(), ...vehicle, created_at: new Date().toISOString() });
                this.saveLocalDB(db);
            }

            this.closeVehicleModal();
            await this.renderPortalContent();
        } catch (err) {
            alert('Could not register vehicle: ' + (err.message || 'Unknown error'));
        } finally {
            btn.disabled = false;
        }
    },

    async deleteVehicle(id) {
        if (!confirm('Remove this registered vehicle?')) return;

        try {
            if (this.currentPartner?.authMode === 'supabase' && Store && Store.supabase) {
                const { error } = await Store.supabase.from('partner_vehicles').delete().eq('id', id);
                if (error) throw new Error(error.message);
            } else {
                const db = this.getLocalDB();
                db.vehicles = db.vehicles.filter(v => String(v.id) !== String(id));
                this.saveLocalDB(db);
            }
            await this.renderPortalContent();
        } catch (err) {
            alert('Could not remove vehicle: ' + (err.message || 'Unknown error'));
        }
    },

    openVehicleModal() {
        const modal = document.getElementById('partner-vehicle-modal');
        if (modal) modal.classList.add('open');
    },

    closeVehicleModal() {
        const modal = document.getElementById('partner-vehicle-modal');
        if (modal) modal.classList.remove('open');
        const form = document.getElementById('partner-vehicle-form');
        if (form) form.reset();
    },

    // ─── Partner Portal Shell ─────────────────────────────────────────────────
    async openPortal() {
        // Hide landing page sections
        ['.bg-canvas', '.navbar', '.hero', '.services', '.request-section', '.footer'].forEach(sel => {
            const el = document.querySelector(sel);
            if (el) el.style.display = 'none';
        });
        const toast = document.getElementById('toast');
        if (toast) toast.style.display = 'none';
        const loginModal = document.getElementById('login-modal');
        if (loginModal) loginModal.style.display = 'none';

        const container = document.getElementById('partner-container');
        if (!container) return;
        container.classList.remove('hidden');
        container.style.display = 'flex';

        await this.renderPortalContent();
    },

    async renderPortalContent() {
        const partner = this.currentPartner;
        if (!partner) return;

        const isAdmin = !!partner.isAdmin;
        const nameEl = document.getElementById('partner-header-name');
        const roleEl = document.getElementById('partner-header-role');
        const avatarEl = document.getElementById('partner-header-avatar');
        if (nameEl) nameEl.textContent = partner.full_name || partner.email;
        if (roleEl) roleEl.textContent = isAdmin ? 'PARTNER ADMIN' : 'VEHICLE OWNER';
        if (avatarEl) {
            const initials = (partner.full_name || 'P').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
            avatarEl.textContent = initials;
        }

        const allPartners = isAdmin ? await this.fetchAllPartners() : [];
        const partnerMap = new Map(allPartners.map(p => [p.id, p]));
        const vehicles = await this.fetchVehicles();
        const approvedCount = vehicles.filter(v => v.status === 'active' || v.status === 'approved').length;
        const pendingCount = vehicles.filter(v => v.status === 'pending').length;

        const main = document.getElementById('partner-main-content');
        if (!main) return;

        const statusBadge = (status) => {
            const s = (status || 'pending').toLowerCase();
            if (s === 'active' || s === 'approved') {
                return `<span class="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 capitalize">${this.escapeHtml(status)}</span>`;
            }
            if (s === 'rejected' || s === 'inactive') {
                return `<span class="px-2.5 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800 capitalize">${this.escapeHtml(status)}</span>`;
            }
            return `<span class="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800 capitalize">Pending Review</span>`;
        };

        const ownersSection = isAdmin ? `
                <!-- Registered Vehicle Owners (Admin Only) -->
                <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                        <h2 class="text-lg font-bold text-gray-800">Registered Vehicle Owners</h2>
                        <span class="text-xs text-gray-400">${allPartners.length} partner${allPartners.length === 1 ? '' : 's'}</span>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left">
                            <thead class="bg-gray-50 border-b border-gray-200">
                                <tr>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Owner Name</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Contact</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">City / NIC</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-200">
                                ${allPartners.length > 0 ? allPartners.map(p => `
                                    <tr class="hover:bg-gray-50">
                                        <td class="px-6 py-3.5 text-sm font-semibold text-gray-900">${this.escapeHtml(p.full_name)}</td>
                                        <td class="px-6 py-3.5 text-sm text-gray-600">
                                            <div>${this.escapeHtml(p.email)}</div>
                                            <div class="text-xs text-gray-400">${this.escapeHtml(p.phone || '—')}</div>
                                        </td>
                                        <td class="px-6 py-3.5 text-xs text-gray-500">
                                            <div>${this.escapeHtml(p.city || '—')}</div>
                                            ${p.nic_or_reg ? `<div>${this.escapeHtml(p.nic_or_reg)}</div>` : ''}
                                        </td>
                                        <td class="px-6 py-3.5">${statusBadge(p.status)}</td>
                                        <td class="px-6 py-3.5 text-right whitespace-nowrap space-x-2">
                                            ${p.status !== 'approved' ? `<button onclick="Partner.updatePartnerStatus('${this.escapeHtml(p.id)}', 'approved')" class="text-emerald-600 hover:text-emerald-800 text-xs font-semibold">Approve</button>` : ''}
                                            ${p.status !== 'rejected' && p.id !== partner.id ? `<button onclick="Partner.updatePartnerStatus('${this.escapeHtml(p.id)}', 'rejected')" class="text-red-600 hover:text-red-800 text-xs font-semibold">Reject</button>` : ''}
                                        </td>
                                    </tr>
                                `).join('') : `
                                    <tr><td colspan="5" class="px-6 py-8 text-center text-sm text-gray-400">No vehicle owners registered yet.</td></tr>
                                `}
                            </tbody>
                        </table>
                    </div>
                </div>
        ` : '';

        main.innerHTML = `
            <div class="max-w-6xl mx-auto space-y-6 fade-in">
                <!-- Welcome Banner -->
                <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div class="flex items-center gap-3 flex-wrap">
                            <h1 class="text-2xl font-bold text-gray-900">Welcome, ${this.escapeHtml(partner.full_name)}</h1>
                            ${isAdmin ? '<span class="px-2.5 py-1 text-xs font-bold rounded-full bg-indigo-100 text-indigo-800">ADMIN</span>' : ''}
                            ${statusBadge(partner.status)}
                        </div>
                        <p class="text-sm text-gray-500 mt-1">
                            ${this.escapeHtml(partner.email)} • ${this.escapeHtml(partner.phone || '—')}
                            ${partner.city ? ` • ${this.escapeHtml(partner.city)}` : ''}
                            ${partner.nic_or_reg ? ` • Reg/NIC: ${this.escapeHtml(partner.nic_or_reg)}` : ''}
                        </p>
                    </div>
                    <button onclick="Partner.openVehicleModal()" class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white shadow-sm transition-all" style="background:linear-gradient(135deg,#3a9158,#2d7346);">
                        <span class="text-lg leading-none">+</span>
                        <span>Register Vehicle</span>
                    </button>
                </div>

                <!-- Summary Cards -->
                <div class="grid grid-cols-1 ${isAdmin ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-4">
                    ${isAdmin ? `
                    <div class="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                        <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Partners</p>
                        <p class="text-3xl font-bold text-indigo-600 mt-1">${allPartners.length}</p>
                    </div>` : ''}
                    <div class="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                        <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Registered Vehicles</p>
                        <p class="text-3xl font-bold text-gray-900 mt-1">${vehicles.length}</p>
                    </div>
                    <div class="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                        <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Approved / Active</p>
                        <p class="text-3xl font-bold text-emerald-600 mt-1">${approvedCount}</p>
                    </div>
                    <div class="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                        <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">Pending Review</p>
                        <p class="text-3xl font-bold text-amber-600 mt-1">${pendingCount}</p>
                    </div>
                </div>

                ${ownersSection}

                <!-- Vehicles Table -->
                <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                        <h2 class="text-lg font-bold text-gray-800">${isAdmin ? 'All Registered Partner Vehicles' : 'My Registered Vehicles'}</h2>
                        <span class="text-xs text-gray-400">${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'}</span>
                    </div>
                    <div class="overflow-x-auto">
                        <table class="w-full text-left">
                            <thead class="bg-gray-50 border-b border-gray-200">
                                <tr>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Plate Number</th>
                                    ${isAdmin ? '<th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Owner</th>' : ''}
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Vehicle Type</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Make / Model</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Capacity</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Docs Expiry</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase">Status</th>
                                    <th class="px-6 py-3 text-xs font-medium text-gray-500 uppercase text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-200">
                                ${vehicles.length > 0 ? vehicles.map(v => {
                                    const owner = partnerMap.get(v.partner_id);
                                    return `
                                    <tr class="hover:bg-gray-50">
                                        <td class="px-6 py-3.5 text-sm font-bold text-gray-900">${this.escapeHtml(v.plate_number)}</td>
                                        ${isAdmin ? `<td class="px-6 py-3.5 text-xs text-gray-600"><div class="font-semibold text-gray-800">${this.escapeHtml(owner?.full_name || '—')}</div><div>${this.escapeHtml(owner?.phone || '')}</div></td>` : ''}
                                        <td class="px-6 py-3.5 text-sm text-gray-700">${this.escapeHtml(v.vehicle_type)}</td>
                                        <td class="px-6 py-3.5 text-sm text-gray-600">${this.escapeHtml([v.make, v.model, v.year].filter(Boolean).join(' ') || '—')}</td>
                                        <td class="px-6 py-3.5 text-sm text-gray-600">${v.capacity_kg ? `${Number(v.capacity_kg).toLocaleString()} kg` : '—'}</td>
                                        <td class="px-6 py-3.5 text-xs text-gray-500">
                                            ${v.insurance_expiry ? `<div>Ins: ${this.escapeHtml(v.insurance_expiry)}</div>` : ''}
                                            ${v.license_expiry ? `<div>Lic: ${this.escapeHtml(v.license_expiry)}</div>` : ''}
                                            ${!v.insurance_expiry && !v.license_expiry ? '—' : ''}
                                        </td>
                                        <td class="px-6 py-3.5">${statusBadge(v.status)}</td>
                                        <td class="px-6 py-3.5 text-right whitespace-nowrap space-x-2">
                                            ${isAdmin && v.status !== 'approved' ? `<button onclick="Partner.updateVehicleStatus('${this.escapeHtml(v.id)}', 'approved')" class="text-emerald-600 hover:text-emerald-800 text-xs font-semibold">Approve</button>` : ''}
                                            ${isAdmin && v.status !== 'rejected' ? `<button onclick="Partner.updateVehicleStatus('${this.escapeHtml(v.id)}', 'rejected')" class="text-amber-600 hover:text-amber-800 text-xs font-semibold">Reject</button>` : ''}
                                            <button onclick="Partner.deleteVehicle('${this.escapeHtml(v.id)}')" class="text-red-600 hover:text-red-800 text-xs font-semibold">Remove</button>
                                        </td>
                                    </tr>`;
                                }).join('') : `
                                    <tr>
                                        <td colspan="${isAdmin ? 8 : 7}" class="px-6 py-12 text-center text-gray-400">
                                            <p class="text-sm mb-3">No vehicles registered yet.</p>
                                            <button onclick="Partner.openVehicleModal()" class="px-4 py-2 rounded-lg text-xs font-semibold text-white" style="background:#3a9158;">+ Register Vehicle</button>
                                        </td>
                                    </tr>
                                `}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    }
};
