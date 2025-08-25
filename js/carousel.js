// 文件作用域：DOMContentLoaded 初始化轮播
document.addEventListener('DOMContentLoaded', () => {
    const container = document.querySelector('.carousel-container');
    const viewport = document.querySelector('.carousel-viewport');
    const track = document.querySelector('.carousel-track');
    const slides = document.querySelector('.feature-grid');
    const prevButton = document.querySelector('.carousel-control.prev');
    const nextButton = document.querySelector('.carousel-control.next');
    const indicators = Array.from(document.querySelectorAll('.indicator'));

    let sectionScrollTimer;

    if (!track || !slides) return;

    const total = slides.children.length; // 记录总卡片数（重排不变）
    let logicalIndex = 0;                 // 逻辑当前卡片索引（0..total-1）
    let isAnimating = false;
    let pendingAction = null;             // 'next' | 'prev' | null
    let step = 0;                         // 每次移动距离（卡片宽度 + gap）

    // 计算每步移动距离：优先用 gap，其次用相邻卡片的相对位移
    function measureStep() {
        const first = slides.querySelector('.glass-card');
        const second = first ? first.nextElementSibling : null;
        if (!first) return 0;

        const slidesStyles = getComputedStyle(slides);
        const gap = parseFloat(slidesStyles.columnGap || slidesStyles.gap || '0');
        const cardWidth = first.getBoundingClientRect().width;

        if (second) {
            const dx = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
            step = dx > 0 ? dx : (cardWidth + gap);
        } else {
            step = cardWidth + gap;
        }
        return step;
    }

    function setTransform(x, withTransition = true) {
        if (!withTransition) {
            track.style.transition = 'none';
        } else {
            track.style.transition = 'transform 0.5s ease';
        }
        track.style.transform = `translateX(${x}px)`;
        if (!withTransition) void track.offsetHeight; // 强制重排
    }

    function updateIndicators() {
        indicators.forEach((el, idx) => {
            el.classList.toggle('active', idx === logicalIndex);
        });
    }

    function goNext() {
        if (isAnimating) return;
        isAnimating = true;
        pendingAction = 'next';
        setTransform(-step, true); // 向左滑动一个步长
    }

    function goPrev() {
        if (isAnimating) return;
        isAnimating = true;
        pendingAction = 'prev';
        // 先把最后一个节点移到最前面，然后设置到 -step，再动画回 0
        const last = slides.lastElementChild;
        if (last) {
            slides.insertBefore(last, slides.firstElementChild);
        }
        setTransform(-step, false);
        requestAnimationFrame(() => {
            setTransform(0, true);
        });
    }

    // 指示器直接跳转（重排 DOM，不做多段动画，简单稳定）
    function jumpTo(index) {
        if (isAnimating) return;
        index = ((index % total) + total) % total;
        if (index === logicalIndex) return;

        const forward = (index - logicalIndex + total) % total; // 需要前进多少步
        if (forward > 0) {
            for (let i = 0; i < forward; i++) {
                slides.appendChild(slides.firstElementChild);
            }
        }
        logicalIndex = index;
        setTransform(0, false);
        updateIndicators();
    }

    // 监听过渡结束，做循环链表的“接尾/接头”并复位 transform
    track.addEventListener('transitionend', (e) => {
        if (e.propertyName !== 'transform') return;

        if (pendingAction === 'next') {
            const first = slides.firstElementChild;
            if (first) slides.appendChild(first); // 头接到尾
            setTransform(0, false);               // 复位
            logicalIndex = (logicalIndex + 1) % total;
        } else if (pendingAction === 'prev') {
            // prev 在动画前已把尾接到头，这里只需更新索引
            logicalIndex = (logicalIndex + total - 1) % total;
        }
        pendingAction = null;
        isAnimating = false;
        updateIndicators();
    });

    // 事件绑定
    prevButton && prevButton.addEventListener('click', goPrev);
    nextButton && nextButton.addEventListener('click', goNext);

    indicators.forEach((dot, idx) => {
        dot.addEventListener('click', () => jumpTo(idx));
    });

    // 自动轮播（悬停暂停，离开恢复）
    let autoTimer = null;
    function startAuto() {
        if (autoTimer) return;
        autoTimer = setInterval(goNext, 5000);
    }
    function stopAuto() {
        if (autoTimer) {
            clearInterval(autoTimer);
            autoTimer = null;
        }
    }
    // 在可交互区域暂停更友好
    [container, viewport, track].forEach(el => {
        if (!el) return;
        el.addEventListener('mouseenter', stopAuto);
        el.addEventListener('mouseleave', startAuto);
    });

    // 初始化
    measureStep();
    setTransform(0, false);
    updateIndicators();
    startAuto();

    // 窗口尺寸变化时，重新计算一步距离并复位
    window.addEventListener('resize', () => {
        measureStep();
        setTransform(0, false);
    });
    
    // ====== Full-page Section Snap on Scroll（仅对 .snap-section 生效） ======
    const sectionNodeList = document.querySelectorAll('section.snap-section');
    const sections = Array.from(sectionNodeList); // 只吸附标记的 section

    function getAnchorElOfSection(sec) {
        return sec.querySelector('h2') || sec;
    }

    function getScrollMarginTopPx(el) {
        const v = getComputedStyle(el).scrollMarginTop || '0px';
        const n = parseFloat(v);
        return Number.isFinite(n) ? n : 0;
    }

    function getCurrentSectionIndex() {
        if (!sections.length) return 0;
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < sections.length; i++) {
            const anchor = getAnchorElOfSection(sections[i]);
            const smt = getScrollMarginTopPx(anchor);
            const top = anchor.getBoundingClientRect().top - smt;
            const dist = Math.abs(top);
            if (dist < bestDist) {
                bestDist = dist;
                bestIdx = i;
            }
        }
        return bestIdx;
    }

    function snapToSection(index) {
        if (!sections.length) return;
        index = Math.max(0, Math.min(index, sections.length - 1));
        const anchor = getAnchorElOfSection(sections[index]);
        const smt = getScrollMarginTopPx(anchor);
        const top = window.scrollY + anchor.getBoundingClientRect().top - smt;

        isSectionScrolling = true;
        window.scrollTo({ top, behavior: 'smooth' });

        clearTimeout(sectionScrollTimer);
        sectionScrollTimer = setTimeout(() => {
            isSectionScrolling = false;
        }, 700);
    }

    function shouldIgnoreWheelEvent(target, e) {
        // 横向滚动或轮播区不接管
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return true;
        if (target.closest('.carousel-container, .carousel-viewport, .feature-grid')) return true;
        return false;
    }

    function handleWheel(e) {
        if (!sections.length) return; // 没有 snap-section 时不接管
        if (isSectionScrolling) {
            e.preventDefault();
            return;
        }
        if (shouldIgnoreWheelEvent(e.target, e)) return;

        const absY = Math.abs(e.deltaY);
        if (absY < 20) return;

        e.preventDefault();
        const dir = e.deltaY > 0 ? 1 : -1;
        const current = getCurrentSectionIndex();
        const next = current + dir;
        if (next >= 0 && next < sections.length) {
            snapToSection(next);
        }
    }

    function handleTouchStart(e) {
        if (e.touches.length !== 1) return;
        touchStartY = e.touches[0].clientY;
    }

    function handleTouchEnd(e) {
        if (!sections.length) return; // 没有 snap-section 时不接管
        if (touchStartY == null) return;
        const endY = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientY : touchStartY;
        const diffY = endY - touchStartY;
        touchStartY = null;

        if (e.target && e.target.closest('.carousel-container, .carousel-viewport, .feature-grid')) return;

        if (Math.abs(diffY) > 50 && !isSectionScrolling) {
            const dir = diffY < 0 ? 1 : -1;
            const current = getCurrentSectionIndex();
            const next = current + dir;
            if (next >= 0 && next < sections.length) {
                snapToSection(next);
            }
        }
    }

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    window.addEventListener('resize', () => {
        isSectionScrolling = false;
        clearTimeout(sectionScrollTimer);
    });

    // Typewriter effect for #typewriterText
    // Typewriter effect: cycle multiple phrases
    (function initTypewriter() {
        const el = document.getElementById('typewriterText');
        if (!el) return;

        const messages = [
            'Click Plugin to Play Videos in Your Language',
            'AI Real-Time Translation & Dubbing',
            'Let language no longer be a barrier to accessing information.'
        ];

        const typingSpeed = 60;     // 打字速度(ms/char)
        const erasingSpeed = 40;    // 擦除速度(ms/char)
        const startDelay = 500;     // 初始延迟
        const holdOnTyped = 1200;   // 打完后的停顿
        const holdOnErased = 400;   // 擦完后的停顿

        let msgIndex = 0;
        let charIndex = 0;

        function type() {
            const text = messages[msgIndex];
            if (charIndex < text.length) {
                el.textContent = text.slice(0, charIndex + 1);
                charIndex++;
                setTimeout(type, typingSpeed);
            } else {
                setTimeout(erase, holdOnTyped);
            }
        }

        function erase() {
            if (charIndex > 0) {
                el.textContent = el.textContent.slice(0, charIndex - 1);
                charIndex--;
                setTimeout(erase, erasingSpeed);
            } else {
                msgIndex = (msgIndex + 1) % messages.length;
                setTimeout(type, holdOnErased);
            }
        }

        el.textContent = '';
        setTimeout(type, startDelay);
    })();
});