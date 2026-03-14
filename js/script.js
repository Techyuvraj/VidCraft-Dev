document.addEventListener('DOMContentLoaded', () => {
    const lockedContent = document.getElementById('locked-content');
    const pricingSection = document.getElementById('pricing-section');

    const navLoginBtn = document.getElementById('nav-login-btn');
    const navEnrollBtn = document.getElementById('nav-enroll-btn');
    const navUserProfile = document.getElementById('nav-user-profile');
    const userGreeting = document.getElementById('user-greeting');
    const navLogoutBtn = document.getElementById('nav-logout-btn');
    const navMenu = document.getElementById('nav-menu');
    const navMenuToggle = document.getElementById('nav-menu-toggle');

    const heroCtaBtn = document.getElementById('hero-cta-btn');

    const loginModal = document.getElementById('login-modal');
    const registerModal = document.getElementById('register-modal');
    const paymentModal = document.getElementById('payment-modal');

    const closeLoginBtn = document.querySelector('.close-login');
    const closeRegisterBtn = document.querySelector('.close-register');
    const closePaymentBtn = paymentModal.querySelector('.close-modal');

    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const paymentForm = document.getElementById('payment-form');

    const loginMessage = document.getElementById('login-message');
    const registerMessage = document.getElementById('register-message');
    const paymentMessage = document.getElementById('payment-message');

    const openRegisterFromLogin = document.getElementById('open-register-from-login');
    const openLoginFromRegister = document.getElementById('open-login-from-register');

    const openPaymentBtns = document.querySelectorAll('.open-payment-modal');
    const paymentBtn = document.querySelector('.payment-btn');

    const videoPlayer = document.getElementById('main-video');
    const videoTitle = document.getElementById('video-title');
    const playlistItems = document.querySelectorAll('.playlist-item');
    const progressText = document.getElementById('progress-text');

    let currentUser = null;

    function closeMobileMenu() {
        navMenu.classList.remove('open');
        navMenuToggle.classList.remove('active');
        navMenuToggle.setAttribute('aria-expanded', 'false');
    }

    function showMessage(element, message, type = 'error') {
        element.textContent = message;
        element.className = `form-message show ${type}`;
    }

    function clearMessage(element) {
        element.textContent = '';
        element.className = 'form-message';
    }

    function openModal(modal) {
        modal.classList.add('show');
    }

    function closeModal(modal) {
        modal.classList.remove('show');
    }

    function hideAllModals() {
        closeModal(loginModal);
        closeModal(registerModal);
        closeModal(paymentModal);
    }

    async function apiFetch(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {}),
            },
            credentials: 'same-origin',
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.message || 'Something went wrong.');
        }

        return data;
    }

    function updateUI() {
        if (currentUser) {
            navLoginBtn.style.display = 'none';
            navUserProfile.style.display = 'flex';
            userGreeting.textContent = `Hi, ${currentUser.name || 'User'}`;

            if (currentUser.purchased) {
                navEnrollBtn.style.display = 'none';
                lockedContent.style.display = 'block';
                pricingSection.style.display = 'none';
                heroCtaBtn.innerHTML = 'Continue Learning <i class="fa-solid fa-play"></i>';
                heroCtaBtn.classList.remove('open-payment-modal');
                heroCtaBtn.onclick = (event) => {
                    event.preventDefault();
                    document.getElementById('video-player').scrollIntoView({ behavior: 'smooth' });
                };
            } else {
                navEnrollBtn.style.display = 'block';
                navEnrollBtn.textContent = 'Upgrade to Pro';
                lockedContent.style.display = 'none';
                pricingSection.style.display = 'block';
                heroCtaBtn.innerHTML = 'Unlock Full Access <i class="fa-solid fa-lock"></i>';
                heroCtaBtn.classList.add('open-payment-modal');
                heroCtaBtn.onclick = openPaymentModal;
            }
        } else {
            navLoginBtn.style.display = 'block';
            navEnrollBtn.style.display = 'block';
            navEnrollBtn.textContent = 'Enroll Now';
            navUserProfile.style.display = 'none';
            lockedContent.style.display = 'none';
            pricingSection.style.display = 'block';
            heroCtaBtn.innerHTML = 'Enroll Now <i class="fa-solid fa-arrow-right"></i>';
            heroCtaBtn.classList.add('open-payment-modal');
            heroCtaBtn.onclick = openPaymentModal;
        }
    }

    async function refreshSession() {
        const data = await apiFetch('/api/auth/me', { method: 'GET' });
        currentUser = data.user;
        updateUI();
    }

    function openLoginModal(prefillMessage = '') {
        clearMessage(registerMessage);
        clearMessage(paymentMessage);

        if (prefillMessage) {
            showMessage(loginMessage, prefillMessage, 'error');
        } else {
            clearMessage(loginMessage);
        }

        closeMobileMenu();
        closeModal(registerModal);
        openModal(loginModal);
    }

    function openRegisterModal() {
        clearMessage(loginMessage);
        clearMessage(paymentMessage);
        clearMessage(registerMessage);
        closeMobileMenu();
        closeModal(loginModal);
        openModal(registerModal);
    }

    function openPaymentModal() {
        closeMobileMenu();
        clearMessage(paymentMessage);

        if (!currentUser) {
            openLoginModal('Please login or create an account before purchasing.');
            return;
        }

        document.getElementById('card-name').value = currentUser.name || '';
        openModal(paymentModal);
    }

    navLoginBtn.addEventListener('click', () => openLoginModal());

    closeLoginBtn.addEventListener('click', () => closeModal(loginModal));
    closeRegisterBtn.addEventListener('click', () => closeModal(registerModal));
    closePaymentBtn.addEventListener('click', () => closeModal(paymentModal));

    openRegisterFromLogin.addEventListener('click', openRegisterModal);
    openLoginFromRegister.addEventListener('click', () => openLoginModal());

    navLogoutBtn.addEventListener('click', async () => {
        try {
            await apiFetch('/api/auth/logout', { method: 'POST' });
            currentUser = null;
            closeMobileMenu();
            updateUI();
        } catch (error) {
            alert(error.message);
        }
    });

    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearMessage(loginMessage);

        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;

        try {
            const data = await apiFetch('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email, password }),
            });

            currentUser = data.user;
            closeModal(loginModal);
            loginForm.reset();
            updateUI();
        } catch (error) {
            showMessage(loginMessage, error.message, 'error');
        }
    });

    registerForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearMessage(registerMessage);

        const name = document.getElementById('register-name').value.trim();
        const email = document.getElementById('register-email').value.trim();
        const password = document.getElementById('register-password').value;

        try {
            const data = await apiFetch('/api/auth/register', {
                method: 'POST',
                body: JSON.stringify({ name, email, password }),
            });

            currentUser = data.user;
            closeModal(registerModal);
            registerForm.reset();
            updateUI();
        } catch (error) {
            showMessage(registerMessage, error.message, 'error');
        }
    });

    paymentForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearMessage(paymentMessage);
        paymentBtn.classList.add('loading');

        try {
            const data = await apiFetch('/api/purchase/demo', {
                method: 'POST',
                body: JSON.stringify({
                    cardName: document.getElementById('card-name').value.trim(),
                }),
            });

            currentUser = data.user;
            paymentBtn.classList.remove('loading');
            closeModal(paymentModal);
            paymentForm.reset();
            updateUI();
            alert('Purchase successful. Your course is now unlocked.');
            document.getElementById('video-player').scrollIntoView({ behavior: 'smooth' });
        } catch (error) {
            paymentBtn.classList.remove('loading');
            showMessage(paymentMessage, error.message, 'error');
        }
    });

    navMenuToggle.addEventListener('click', () => {
        const isOpen = navMenu.classList.toggle('open');
        navMenuToggle.classList.toggle('active', isOpen);
        navMenuToggle.setAttribute('aria-expanded', String(isOpen));
    });

    openPaymentBtns.forEach((button) => {
        button.addEventListener('click', () => {
            if (button.classList.contains('open-payment-modal')) {
                openPaymentModal();
            }
        });
    });

    window.addEventListener('click', (event) => {
        if (event.target === loginModal) closeModal(loginModal);
        if (event.target === registerModal) closeModal(registerModal);
        if (event.target === paymentModal) closeModal(paymentModal);
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 600) {
            closeMobileMenu();
        }
    });

    if (videoPlayer) {
        playlistItems.forEach((item, index) => {
            item.addEventListener('click', () => {
                playlistItems.forEach((playlistItem) => {
                    playlistItem.classList.remove('active');
                    const icon = playlistItem.querySelector('.play-icon i');
                    icon.classList.remove('fa-circle-play', 'fa-solid');
                    icon.classList.add('fa-circle-play', 'fa-regular');
                });

                item.classList.add('active');
                const icon = item.querySelector('.play-icon i');
                icon.classList.remove('fa-regular');
                icon.classList.add('fa-solid');

                videoPlayer.src = item.getAttribute('data-src');
                videoTitle.textContent = item.getAttribute('data-title');
                videoPlayer.play();
                progressText.textContent = `${index + 1}/${playlistItems.length} Videos`;
            });
        });

        videoPlayer.addEventListener('ended', () => {
            const currentActive = document.querySelector('.playlist-item.active');

            if (currentActive && currentActive.nextElementSibling) {
                currentActive.nextElementSibling.click();
            }
        });
    }

    document.querySelectorAll('.accordion-header').forEach((header) => {
        header.addEventListener('click', () => {
            const accordion = header.parentElement;
            accordion.classList.toggle('active');
        });
    });

    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
        anchor.addEventListener('click', function (event) {
            const target = document.querySelector(this.getAttribute('href'));

            if (target) {
                event.preventDefault();
                target.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });

    refreshSession().catch(() => {
        currentUser = null;
        updateUI();
    });
});
