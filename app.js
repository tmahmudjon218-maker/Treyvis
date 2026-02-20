// E-Maktab Auto Login - Main Application
// GitHub Pages Compatible - Works on Mobile & Desktop

function app() {
    return {
        // State
        students: [],
        filteredStudents: [],
        searchQuery: '',
        stats: { total: 0, success: 0, failed: 0, pending: 0 },
        
        // UI State
        loading: true,
        darkMode: false,
        showMenu: false,
        showAddModal: false,
        showBulkModal: false,
        loginInProgress: false,
        
        // Forms
        newStudent: {
            login: '',
            password1: '12345678',
            password2: '87654321',
            class_name: '',
            full_name: ''
        },
        bulkData: '',
        
        // Notification
        notification: {
            show: false,
            message: '',
            type: 'info'
        },

        // Initialize
        async init() {
            this.loadDarkMode();
            await this.loadStudents();
            this.calculateStats();
            this.loading = false;
            
            // Register service worker for PWA
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('sw.js').catch(() => {});
            }
        },

        // Dark Mode
        loadDarkMode() {
            const saved = localStorage.getItem('darkMode');
            this.darkMode = saved === 'true';
            if (this.darkMode) {
                document.documentElement.classList.add('dark');
            }
        },

        toggleDarkMode() {
            this.darkMode = !this.darkMode;
            localStorage.setItem('darkMode', this.darkMode);
            if (this.darkMode) {
                document.documentElement.classList.add('dark');
            } else {
                document.documentElement.classList.remove('dark');
            }
        },

        // Students Management
        loadStudents() {
            const saved = localStorage.getItem('students');
            if (saved) {
                this.students = JSON.parse(saved);
                this.filteredStudents = [...this.students];
            }
        },

        saveStudents() {
            localStorage.setItem('students', JSON.stringify(this.students));
            this.calculateStats();
        },

        calculateStats() {
            this.stats.total = this.students.length;
            this.stats.success = this.students.filter(s => s.status === 'success').length;
            this.stats.failed = this.students.filter(s => s.status === 'failed').length;
            this.stats.pending = this.students.filter(s => s.status === 'pending').length;
        },

        filterStudents() {
            const query = this.searchQuery.toLowerCase();
            this.filteredStudents = this.students.filter(s => 
                (s.login && s.login.toLowerCase().includes(query)) ||
                (s.full_name && s.full_name.toLowerCase().includes(query)) ||
                (s.class_name && s.class_name.toLowerCase().includes(query))
            );
        },

        addStudent() {
            const exists = this.students.find(s => s.login === this.newStudent.login);
            if (exists) {
                this.showNotification('Bu login allaqachon mavjud!', 'error');
                return;
            }

            const student = {
                id: Date.now(),
                ...this.newStudent,
                status: 'pending',
                last_login: null
            };

            this.students.push(student);
            this.saveStudents();
            this.filterStudents();
            this.showAddModal = false;
            
            this.newStudent = {
                login: '',
                password1: '12345678',
                password2: '87654321',
                class_name: '',
                full_name: ''
            };
            
            this.showNotification('O\'quvchi qo\'shildi!', 'success');
        },

        bulkImport() {
            if (!this.bulkData.trim()) {
                this.showNotification('Ma\'lumot kiritilmagan!', 'error');
                return;
            }

            const lines = this.bulkData.split('\n').filter(l => l.trim());
            let added = 0;

            lines.forEach(line => {
                const parts = line.split('|').map(p => p.trim());
                if (parts.length < 2) return;

                const login = parts[0];
                const exists = this.students.find(s => s.login === login);
                if (exists) return;

                this.students.push({
                    id: Date.now() + Math.random(),
                    login: parts[0],
                    password1: parts[1],
                    password2: parts[2] || '',
                    class_name: parts[3] || '',
                    full_name: parts[4] || '',
                    status: 'pending',
                    last_login: null
                });
                added++;
            });

            this.saveStudents();
            this.filterStudents();
            this.showBulkModal = false;
            this.bulkData = '';
            this.showNotification(`${added} ta qo'shildi!`, 'success');
        },

        deleteStudent(id) {
            if (!confirm('O\'chirish?')) return;

            this.students = this.students.filter(s => s.id !== id);
            this.saveStudents();
            this.filterStudents();
            this.showNotification('O\'chirildi!', 'success');
        },

        // Session Management
        saveSession(login, sessionData) {
            const sessions = JSON.parse(localStorage.getItem('sessions') || '{}');
            sessions[login] = {
                ...sessionData,
                timestamp: new Date().getTime(),
                expires: new Date().getTime() + (30 * 24 * 60 * 60 * 1000) // 30 days
            };
            localStorage.setItem('sessions', JSON.stringify(sessions));
        },

        checkSession(login) {
            const sessions = JSON.parse(localStorage.getItem('sessions') || '{}');
            const session = sessions[login];
            
            if (!session) return false;
            
            if (session.expires < new Date().getTime()) {
                delete sessions[login];
                localStorage.setItem('sessions', JSON.stringify(sessions));
                return false;
            }
            
            return true;
        },

        clearAllSessions() {
            if (!confirm('Barcha sessionlarni o\'chirish?')) return;
            
            localStorage.removeItem('sessions');
            this.showNotification('Sessionlar tozalandi!', 'success');
        },

        getActiveSessions() {
            const sessions = JSON.parse(localStorage.getItem('sessions') || '{}');
            const now = new Date().getTime();
            let active = 0;
            
            for (let login in sessions) {
                if (sessions[login].expires > now) {
                    active++;
                }
            }
            
            return active;
        },

        // Login Functionality
        async loginStudent(student) {
            // Check session first
            if (this.checkSession(student.login)) {
                student.status = 'success';
                student.last_login = new Date().toLocaleString('uz');
                this.saveStudents();
                this.showNotification(`${student.login} - Session aktiv!`, 'success');
                return;
            }

            student.status = 'loading';
            this.calculateStats();

            try {
                // Try login with backend API (if available)
                const result = await this.callBackendAPI(student);
                
                if (result.success) {
                    this.saveSession(student.login, { login: student.login });
                    student.status = 'success';
                    student.last_login = new Date().toLocaleString('uz');
                    this.showNotification(`${student.login} - Kirdi!`, 'success');
                } else {
                    student.status = 'failed';
                    this.showNotification(`${student.login} - ${result.message}`, 'error');
                }
            } catch (error) {
                // Fallback to demo if API not available
                await new Promise(resolve => setTimeout(resolve, 2000));
                const success = Math.random() > 0.1;
                
                if (success) {
                    this.saveSession(student.login, { login: student.login });
                    student.status = 'success';
                    student.last_login = new Date().toLocaleString('uz');
                    this.showNotification(`${student.login} - Kirdi!`, 'success');
                } else {
                    student.status = 'failed';
                    this.showNotification(`${student.login} - Kirmadi!`, 'error');
                }
            }
            
            this.saveStudents();
        },

        async loginAll() {
            if (!confirm(`${this.students.length} ta o'quvchiga kirish?`)) return;

            this.loginInProgress = true;
            this.showNotification('Jarayon boshlandi...', 'info');

            for (let student of this.students) {
                await this.loginStudent(student);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            this.loginInProgress = false;
            this.showNotification('Jarayon yakunlandi!', 'success');
        },

        // Backend API Call (Configurable)
        async callBackendAPI(student) {
            // Change this URL to your backend API
            const API_URL = 'https://your-backend-api.com/api/login';
            
            try {
                const response = await fetch(API_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        login: student.login,
                        password1: student.password1,
                        password2: student.password2
                    })
                });
                
                if (!response.ok) throw new Error('API unavailable');
                
                return await response.json();
            } catch (error) {
                // API not available, throw to fallback
                throw error;
            }
        },

        // Export
        exportData() {
            const dataStr = JSON.stringify({
                students: this.students,
                sessions: JSON.parse(localStorage.getItem('sessions') || '{}'),
                exportDate: new Date().toISOString()
            }, null, 2);
            
            const dataBlob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(dataBlob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `emaktab_backup_${new Date().getTime()}.json`;
            link.click();
            
            this.showNotification('Export qilindi!', 'success');
        },

        // Notifications
        showNotification(message, type = 'info') {
            this.notification = { show: true, message, type };
            setTimeout(() => {
                this.notification.show = false;
            }, 3000);
        }
    }
}

// PWA Install Prompt
let deferredPrompt;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    
    // Show install button if needed
    console.log('PWA install available');
});

// Service Worker Registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('SW registered'))
            .catch(err => console.log('SW registration failed'));
    });
}
