(() => {
    "use strict";

    /* =====================================================
       0. DREAMESE PROJECT MANAGER — LƯU THAY ĐỔI TRỰC TIẾP

       DPM.html lưu phiên bản HTML theo đúng tên file project
       trong IndexedDB. Mỗi trang project đọc bản đã lưu trước
       khi khởi tạo giao diện. File HTML gốc trên ổ đĩa vẫn được
       giữ nguyên cho đến khi người dùng chọn "Ghi cố định".
    ===================================================== */
    const PROJECT_SAVE_DB = "dreamese-site-manager";
    const PROJECT_SAVE_STORE = "project-pages";
    const PROJECT_SAVE_VERSION = 1;
    const PROJECT_SAVE_CHANNEL = "dreamese-project-updates";

    function currentProjectFileName() {
        const pathName = decodeURIComponent(window.location.pathname || "");
        return pathName.split("/").filter(Boolean).pop() || "";
    }

    function openProjectSaveDatabase() {
        return new Promise((resolve, reject) => {
            if (!("indexedDB" in window)) {
                reject(new Error("Trình duyệt không hỗ trợ IndexedDB."));
                return;
            }

            const request = indexedDB.open(PROJECT_SAVE_DB, PROJECT_SAVE_VERSION);

            request.onupgradeneeded = () => {
                const database = request.result;
                if (!database.objectStoreNames.contains(PROJECT_SAVE_STORE)) {
                    database.createObjectStore(PROJECT_SAVE_STORE, { keyPath: "fileName" });
                }
            };

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error("Không mở được dữ liệu project."));
        });
    }

    async function readSavedProjectPage(fileName) {
        if (!fileName) return null;

        try {
            const database = await openProjectSaveDatabase();
            const record = await new Promise((resolve, reject) => {
                const transaction = database.transaction(PROJECT_SAVE_STORE, "readonly");
                const request = transaction.objectStore(PROJECT_SAVE_STORE).get(fileName);
                request.onsuccess = () => resolve(request.result || null);
                request.onerror = () => reject(request.error);
            });
            database.close();
            if (record) return record;
        } catch (error) {
            console.warn("Không đọc được bản project từ IndexedDB:", error);
        }

        try {
            const fallback = localStorage.getItem(`dreamese-project-page:${fileName}`);
            return fallback ? JSON.parse(fallback) : null;
        } catch (error) {
            return null;
        }
    }

    async function applySavedProjectPage() {
        const fileName = currentProjectFileName();
        if (!fileName || !/\.html?$/i.test(fileName)) return false;

        const record = await readSavedProjectPage(fileName);
        const currentRevision = document.documentElement.dataset.dreameseProjectRevision || "";

        if (!record?.html || !record.revision || record.revision === currentRevision) {
            return false;
        }

        document.open();
        document.write(record.html);
        document.close();
        return true;
    }

    function watchProjectManagerUpdates() {
        if (!("BroadcastChannel" in window)) return;

        const channel = new BroadcastChannel(PROJECT_SAVE_CHANNEL);
        channel.addEventListener("message", (event) => {
            const fileName = currentProjectFileName();
            if (event.data?.fileName === fileName) window.location.reload();
        });
    }


    /* =====================================================
       1. DREAMese BRAND SLOTS
       Keep the Dreamese mark and clear former partner slots.
    ===================================================== */
    function fitDreameseTagline(el) {
    if (!el) return;
    const fit = () => {
      if (!el.isConnected || !el.clientWidth) return;
      const length = Array.from(el.textContent.trim()).length;
      if (length < 2) return;
      el.style.letterSpacing = '0px';
      const range = document.createRange();
      range.selectNodeContents(el);
      const natural = range.getBoundingClientRect().width;
      const tracking = (el.clientWidth - natural) / (length - 1);
      el.style.letterSpacing = Math.max(0, tracking).toFixed(3) + 'px';
    };
    if (!el._dreameseFit) {
      el._dreameseFit = fit;
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(fit);
        observer.observe(el);
      } else {
        window.addEventListener('resize', fit);
      }
      if (document.fonts) document.fonts.ready.then(fit);
    }
    el._dreameseFit();
  }
  function renderPartner() {
        const templates = {
            header: `
                <a href="index.html" class="logo-link">
                    <img class="brand-mark" src="assets/logo/temp-con-bang.svg?v=3" alt="">
                    <div class="logo-stack">
                        <img class="brand-wordmark" src="assets/logo/dreamese-wordmark.svg?v=4" alt="DREAMESE">
                        <span class="brand-tagline">Architecture &amp; Interior Design</span>
                    </div>
                </a>
            `,
            hero: "",
            footer: ""
        };

        document.querySelectorAll("[data-brand-slot]").forEach((slot) => {
            const template = templates[slot.dataset.brandSlot];
            if (template !== undefined) slot.innerHTML = template;
            fitDreameseTagline(slot.querySelector('.brand-tagline'));
        });
    }

    /* =====================================================
       2. LAZY LOAD THEO TỪNG TRANG SLIDER
       Không thay đổi grid, tỷ lệ ảnh hay kích thước layout.
       Trang đầu dùng native loading="lazy"; các trang sau chỉ
       được gán src khi người dùng chuyển đến trang đó.
    ===================================================== */
    function loadPage(page) {
        if (!page || page.dataset.loaded === "true") return;

        page.querySelectorAll("img[data-src]").forEach((image) => {
            image.src = image.dataset.src;
            image.removeAttribute("data-src");
        });

        page.dataset.loaded = "true";
    }

    /* =====================================================
       3. BỘ ĐIỀU KHIỂN CON LĂN

       Trackpad thường phát ra nhiều wheel event cho một lần lăn.
       Bộ tích lũy và khóa nhịp bên dưới giúp mỗi thao tác chỉ
       chuyển đúng một trang hoặc một ảnh.
    ===================================================== */
    function createWheelNavigator({
        element,
        onNext,
        onPrevious,
        canGoNext = () => true,
        canGoPrevious = () => true,
        threshold = 55,
        cooldown = 420,
        alwaysCapture = false
    }) {
        if (!element) return () => {};

        let accumulatedDelta = 0;
        let locked = false;
        let resetTimer = null;

        function resetAccumulator() {
            accumulatedDelta = 0;
            window.clearTimeout(resetTimer);
            resetTimer = null;
        }

        function handleWheel(event) {
            const dominantDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX)
                ? event.deltaY
                : event.deltaX;

            if (!dominantDelta) return;

            const movingForward = dominantDelta > 0;
            const canMove = movingForward ? canGoNext() : canGoPrevious();

            /*
               Ở gallery thường, chỉ chặn cuộn trang khi slider còn
               có thể di chuyển theo hướng đó. Trong lightbox thì luôn
               giữ wheel để trang phía sau không bị cuộn.
            */
            if (alwaysCapture || canMove) {
                event.preventDefault();
            }

            if (!canMove || locked) return;

            accumulatedDelta += dominantDelta;
            window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(resetAccumulator, 180);

            if (Math.abs(accumulatedDelta) < threshold) return;

            locked = true;

            if (accumulatedDelta > 0) {
                onNext();
            } else {
                onPrevious();
            }

            resetAccumulator();

            window.setTimeout(() => {
                locked = false;
            }, cooldown);
        }

        element.addEventListener("wheel", handleWheel, { passive: false });

        return () => {
            resetAccumulator();
            element.removeEventListener("wheel", handleWheel);
        };
    }

    /* =====================================================
       4. GALLERY SLIDER — TRƯỢT TỪNG CỘT ẢNH

       Cấu trúc dữ liệu gốc vẫn giữ nguyên trong HTML:
       - Mỗi .gallery-page có tối đa 10 ảnh.
       - 5 ảnh đầu thuộc hàng trên.
       - 5 ảnh sau thuộc hàng dưới.

       Ví dụ trạng thái đầu:
       [1] [2] [3] [4] [5]
       [6] [7] [8] [9] [10]

       Sau một lần lăn / bấm / vuốt:
       [2] [3] [4] [5] [11]
       [7] [8] [9] [10] [16]

       DESKTOP:
       - Mỗi lần lăn chỉ dịch đúng 1 cột ảnh.

       MOBILE:
       - Vuốt ngang chỉ dịch đúng 1 cột ảnh.
       - Vuốt dọc vẫn cuộn trang web bình thường.
    ===================================================== */
    function injectColumnSliderStyles() {
        if (document.getElementById("project-column-slider-styles")) return;

        const style = document.createElement("style");
        style.id = "project-column-slider-styles";
        style.textContent = `
            #galleryTrack.gallery-track--column-slider {
                display: grid !important;
                grid-template-rows: repeat(2, minmax(0, auto));
                gap: 12px;
                min-width: 0;
                padding: 0 6px;
                transform: none !important;
                transition: none !important;
                will-change: auto;
            }

            .gallery-row-viewport {
                width: 100%;
                min-width: 0;
                overflow: hidden;
            }

            .gallery-row-track {
                display: flex;
                gap: 12px;
                width: 100%;
                min-width: 0;
                transform: translate3d(0, 0, 0);
                transition: transform 0.6s cubic-bezier(0.25, 1, 0.5, 1);
                will-change: transform;
            }

            .gallery-row-track img {
                display: block;
                flex: 0 0 auto;
                width: auto;
                max-width: none;
                aspect-ratio: 4 / 3;
                object-fit: cover;
                cursor: pointer;
                border-radius: 10px;
                background: #1a1a1a;
                transition: transform 0.3s ease, filter 0.3s ease;
                user-select: none;
                -webkit-user-drag: none;
            }

            .gallery-row-track img:hover {
                transform: scale(1.02);
                filter: brightness(1.1);
            }

            @media (max-width: 700px) {
                #galleryTrack.gallery-track--column-slider {
                    gap: 8px;
                    padding: 0 4px;
                }

                .gallery-row-track {
                    gap: 8px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function initSlider() {
        const track = document.getElementById("galleryTrack");
        const sourcePages = Array.from(document.querySelectorAll(".gallery-page"));
        const prevBtn = document.getElementById("prevBtn");
        const nextBtn = document.getElementById("nextBtn");

        if (!track || !sourcePages.length || !prevBtn || !nextBtn) return;

        injectColumnSliderStyles();

        const SOURCE_COLUMNS_PER_ROW = 5;
        const IMAGES_PER_SOURCE_PAGE = SOURCE_COLUMNS_PER_ROW * 2;
        const allImages = [];
        const topRowImages = [];
        const bottomRowImages = [];

        /*
           Chia lại dữ liệu theo đúng hai dòng của từng trang HTML.
           Không đổi thứ tự ảnh trong lightbox.
        */
        sourcePages.forEach((page) => {
            const pageImages = Array.from(page.querySelectorAll("img"));

            pageImages.forEach((image) => {
                image.dataset.galleryIndex = String(allImages.length);
                allImages.push(image);
            });

            for (let start = 0; start < pageImages.length; start += IMAGES_PER_SOURCE_PAGE) {
                const group = pageImages.slice(start, start + IMAGES_PER_SOURCE_PAGE);

                topRowImages.push(...group.slice(0, SOURCE_COLUMNS_PER_ROW));
                bottomRowImages.push(...group.slice(
                    SOURCE_COLUMNS_PER_ROW,
                    IMAGES_PER_SOURCE_PAGE
                ));
            }
        });

        const topViewport = document.createElement("div");
        const bottomViewport = document.createElement("div");
        const topRowTrack = document.createElement("div");
        const bottomRowTrack = document.createElement("div");

        topViewport.className = "gallery-row-viewport";
        bottomViewport.className = "gallery-row-viewport";
        topRowTrack.className = "gallery-row-track gallery-row-track--top";
        bottomRowTrack.className = "gallery-row-track gallery-row-track--bottom";

        topViewport.appendChild(topRowTrack);
        bottomViewport.appendChild(bottomRowTrack);

        /*
           Xóa các page cũ khỏi vùng hiển thị, sau đó dùng lại chính
           các thẻ img cũ trong hai đường chạy liên tục.
        */
        track.replaceChildren(topViewport, bottomViewport);
        track.classList.add("gallery-track--column-slider");

        topRowImages.forEach((image) => topRowTrack.appendChild(image));
        bottomRowImages.forEach((image) => bottomRowTrack.appendChild(image));

        const gestureArea = track.parentElement || track;
        let currentColumn = 0;
        let visibleColumns = 5;
        let columnStep = 0;
        let touchStartX = 0;
        let touchStartY = 0;
        let touchCurrentX = 0;
        let touchCurrentY = 0;
        let horizontalGesture = false;
        let suppressClickUntil = 0;
        let resizeTimer = null;

        gestureArea.style.touchAction = "pan-y";

        function getVisibleColumnCount() {
            const preferred = Number(track.dataset.imageWidth);
            if (preferred > 0) {
                return Math.max(1, Math.min(12, Math.round(topViewport.clientWidth / preferred)));
            }
            if (window.innerWidth <= 700) return 2;
            if (window.innerWidth <= 1000) return 3;
            return 5;
        }

        function getLongestRowLength() {
            return Math.max(topRowImages.length, bottomRowImages.length);
        }

        function getMaximumColumn() {
            return Math.max(0, getLongestRowLength() - visibleColumns);
        }

        function canGoNext() {
            return currentColumn < getMaximumColumn();
        }

        function canGoPrevious() {
            return currentColumn > 0;
        }

        function loadImage(image) {
            if (!image || !image.dataset.src) return;

            image.src = image.dataset.src;
            image.removeAttribute("data-src");
        }

        function loadVisibleImages() {
            const preloadStart = Math.max(0, currentColumn - 1);
            const preloadEnd = currentColumn + visibleColumns + 1;

            [topRowImages, bottomRowImages].forEach((rowImages) => {
                for (let index = preloadStart; index <= preloadEnd; index += 1) {
                    loadImage(rowImages[index]);
                }
            });
        }

        function setRowTransition(enabled) {
            const transition = enabled
                ? "transform 0.6s cubic-bezier(0.25, 1, 0.5, 1)"
                : "none";

            topRowTrack.style.transition = transition;
            bottomRowTrack.style.transition = transition;
        }

        function applyRowTransform(extraOffset = 0, animate = true) {
            setRowTransition(animate);

            const translateX = -(currentColumn * columnStep) + extraOffset;
            const transform = `translate3d(${translateX}px, 0, 0)`;

            topRowTrack.style.transform = transform;
            bottomRowTrack.style.transform = transform;
        }

        function updateButtons() {
            const firstColumn = !canGoPrevious();
            const lastColumn = !canGoNext();

            prevBtn.classList.toggle("disabled", firstColumn);
            nextBtn.classList.toggle("disabled", lastColumn);
            prevBtn.disabled = firstColumn;
            nextBtn.disabled = lastColumn;
        }

        function measureGallery() {
            visibleColumns = getVisibleColumnCount();

            const rowWidth = topViewport.clientWidth;
            const rowStyle = window.getComputedStyle(topRowTrack);
            const gap = Number.parseFloat(rowStyle.columnGap || rowStyle.gap) || 12;
            const imageWidth = Math.max(
                1,
                (rowWidth - gap * (visibleColumns - 1)) / visibleColumns
            );

            [...topRowImages, ...bottomRowImages].forEach((image) => {
                image.style.flexBasis = `${imageWidth}px`;
                image.style.width = `${imageWidth}px`;
            });

            columnStep = imageWidth + gap;
            currentColumn = Math.min(currentColumn, getMaximumColumn());

            applyRowTransform(0, false);
            updateButtons();
            loadVisibleImages();
        }

        function goToColumn(columnIndex) {
            const safeColumn = Math.max(
                0,
                Math.min(columnIndex, getMaximumColumn())
            );

            if (safeColumn === currentColumn) {
                applyRowTransform(0, true);
                return;
            }

            currentColumn = safeColumn;
            loadVisibleImages();
            applyRowTransform(0, true);
            updateButtons();
        }

        function nextColumn() {
            if (canGoNext()) goToColumn(currentColumn + 1);
        }

        function previousColumn() {
            if (canGoPrevious()) goToColumn(currentColumn - 1);
        }

        nextBtn.addEventListener("click", nextColumn);
        prevBtn.addEventListener("click", previousColumn);

        createWheelNavigator({
            element: gestureArea,
            onNext: nextColumn,
            onPrevious: previousColumn,
            canGoNext,
            canGoPrevious,
            threshold: 45,
            cooldown: 360
        });

        gestureArea.addEventListener("touchstart", (event) => {
            if (event.touches.length !== 1) return;

            const touch = event.touches[0];
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
            touchCurrentX = touchStartX;
            touchCurrentY = touchStartY;
            horizontalGesture = false;
        }, { passive: true });

        gestureArea.addEventListener("touchmove", (event) => {
            if (event.touches.length !== 1) return;

            const touch = event.touches[0];
            touchCurrentX = touch.clientX;
            touchCurrentY = touch.clientY;

            const deltaX = touchCurrentX - touchStartX;
            const deltaY = touchCurrentY - touchStartY;

            if (Math.abs(deltaX) > Math.abs(deltaY) + 8) {
                horizontalGesture = true;
                event.preventDefault();

                const limitedDelta = Math.max(-columnStep, Math.min(deltaX, columnStep));

                if (
                    (limitedDelta > 0 && !canGoPrevious()) ||
                    (limitedDelta < 0 && !canGoNext())
                ) {
                    applyRowTransform(limitedDelta * 0.2, false);
                } else {
                    applyRowTransform(limitedDelta, false);
                }
            }
        }, { passive: false });

        gestureArea.addEventListener("touchend", () => {
            if (!horizontalGesture) return;

            const deltaX = touchCurrentX - touchStartX;
            const swipeThreshold = Math.min(65, Math.max(45, columnStep * 0.22));

            if (deltaX <= -swipeThreshold) {
                nextColumn();
                suppressClickUntil = Date.now() + 350;
            } else if (deltaX >= swipeThreshold) {
                previousColumn();
                suppressClickUntil = Date.now() + 350;
            } else {
                applyRowTransform(0, true);
            }

            horizontalGesture = false;
        }, { passive: true });

        gestureArea.addEventListener("touchcancel", () => {
            horizontalGesture = false;
            applyRowTransform(0, true);
        }, { passive: true });

        /* Không mở ảnh do click giả phát sinh ngay sau khi vuốt. */
        gestureArea.addEventListener("click", (event) => {
            if (Date.now() < suppressClickUntil) {
                event.preventDefault();
                event.stopPropagation();
            }
        }, true);

        window.addEventListener("resize", () => {
            window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(measureGallery, 120);
        });

        measureGallery();
    }

    /* =====================================================
       5. LIGHTBOX

       DESKTOP:
       - Lăn xuống: ảnh tiếp theo.
       - Lăn lên: ảnh trước.

       MOBILE:
       - Vuốt từ dưới lên trên: ảnh tiếp theo.
       - Vuốt từ trên xuống dưới: quay lại ảnh trước.
       - Trong lightbox, thao tác dọc không cuộn trang phía sau.
    ===================================================== */
    function initLightbox() {
        const lightbox = document.getElementById("lightbox");
        const lbImg = document.getElementById("lightboxImg");
        if (lbImg && !document.getElementById('lbTitle')) {
            const box = document.createElement('div');
            box.className = 'lb-caption';
            box.innerHTML = '<h4 id="lbTitle"></h4><p id="lbDesc"></p>';
            lbImg.after(box);
        }
        const lbTitle = document.getElementById("lbTitle");
        const lbDesc = document.getElementById("lbDesc");
        const lbPrev = document.getElementById("lbPrev");
        const lbNext = document.getElementById("lbNext");
        const closeLb = document.getElementById("closeLb");
        const allImages = Array.from(
            document.querySelectorAll(".gallery-row-track img, .gallery-page img")
        ).sort((firstImage, secondImage) => {
            const firstIndex = Number(firstImage.dataset.galleryIndex ?? 0);
            const secondIndex = Number(secondImage.dataset.galleryIndex ?? 0);
            return firstIndex - secondIndex;
        });

        if (!lightbox || !lbImg || !lbTitle || !lbDesc || !lbPrev || !lbNext || !closeLb) {
            return;
        }

        const caption=lbTitle.closest('.lb-caption');
        if(caption){
            for(const type of ['wheel','touchstart','touchmove','touchend']){
                caption.addEventListener(type,event=>{
                    if(caption.scrollHeight>caption.clientHeight)event.stopPropagation();
                },{passive:true});
            }
        }
        let currentIndex = 0;
        let previousBodyOverflow = "";
        let touchStartX = 0;
        let touchStartY = 0;
        let touchCurrentX = 0;
        let touchCurrentY = 0;
        let verticalGesture = false;

        lightbox.style.touchAction = "none";

        function imageSource(image) {
            return image.dataset.src || image.getAttribute("src") || "";
        }

        function preloadAround(index) {
            const indexes = [
                (index + 1) % allImages.length,
                (index - 1 + allImages.length) % allImages.length
            ];

            indexes.forEach((imageIndex) => {
                const source = imageSource(allImages[imageIndex]);
                if (!source) return;

                const preload = new Image();
                preload.src = source;
            });
        }

        function resetTouchPreview() {
            lbImg.style.transition = "transform 180ms ease, opacity 180ms ease";
            lbImg.style.transform = "translate3d(0, 0, 0)";
            lbImg.style.opacity = "1";

            window.setTimeout(() => {
                lbImg.style.removeProperty("transition");
            }, 200);
        }

        function openLightbox(index) {
            currentIndex = (index + allImages.length) % allImages.length;

            const image = allImages[currentIndex];
            const source = imageSource(image);

            if (!source) return;

            /* Nếu ảnh thuộc trang chưa mở, chỉ tải riêng ảnh đang xem. */
            if (image.dataset.src) {
                image.src = image.dataset.src;
                image.removeAttribute("data-src");
            }

            lbImg.src = source;
            lbImg.alt = image.alt || "Ảnh công trình Dreamese Studio";
            lbTitle.textContent = image.dataset.title || "";
            lbDesc.textContent = image.dataset.desc || "";
            if(caption){
                caption.hidden=!(lbTitle.textContent.trim() || lbDesc.textContent.trim());
                caption.scrollTop=0;
            }

            if (!lightbox.classList.contains("active")) {
                previousBodyOverflow = document.body.style.overflow;
            }

            lightbox.classList.add("active");
            document.body.style.overflow = "hidden";
            resetTouchPreview();
            preloadAround(currentIndex);
        }

        const previewIndex=allImages.findIndex(img=>img.dataset.previewCaption==='true');
        if(previewIndex>=0) openLightbox(previewIndex);

        function showNextImage() {
            openLightbox(currentIndex + 1);
        }

        function showPreviousImage() {
            openLightbox(currentIndex - 1);
        }

        function closeLightbox() {
            lightbox.classList.remove("active");
            document.body.style.overflow = previousBodyOverflow;
            resetTouchPreview();
        }

        allImages.forEach((image, index) => {
            image.addEventListener("click", () => openLightbox(index));
        });

        lbNext.addEventListener("click", (event) => {
            event.stopPropagation();
            showNextImage();
        });

        lbPrev.addEventListener("click", (event) => {
            event.stopPropagation();
            showPreviousImage();
        });

        closeLb.addEventListener("click", closeLightbox);

        createWheelNavigator({
            element: lightbox,
            onNext: showNextImage,
            onPrevious: showPreviousImage,
            threshold: 45,
            cooldown: 380,
            alwaysCapture: true
        });

        lightbox.addEventListener("touchstart", (event) => {
            if (!lightbox.classList.contains("active") || event.touches.length !== 1) {
                return;
            }

            const touch = event.touches[0];
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
            touchCurrentX = touchStartX;
            touchCurrentY = touchStartY;
            verticalGesture = false;
        }, { passive: true });

        lightbox.addEventListener("touchmove", (event) => {
            if (!lightbox.classList.contains("active") || event.touches.length !== 1) {
                return;
            }

            const touch = event.touches[0];
            touchCurrentX = touch.clientX;
            touchCurrentY = touch.clientY;

            const deltaX = touchCurrentX - touchStartX;
            const deltaY = touchCurrentY - touchStartY;

            if (Math.abs(deltaY) > Math.abs(deltaX) + 8) {
                verticalGesture = true;
                event.preventDefault();

                const limitedDelta = Math.max(-120, Math.min(deltaY, 120));
                const fade = Math.max(0.65, 1 - Math.abs(limitedDelta) / 420);

                lbImg.style.transform = `translate3d(0, ${limitedDelta * 0.35}px, 0)`;
                lbImg.style.opacity = String(fade);
            }
        }, { passive: false });

        lightbox.addEventListener("touchend", () => {
            if (!verticalGesture) {
                resetTouchPreview();
                return;
            }

            const deltaY = touchCurrentY - touchStartY;
            const swipeThreshold = 60;

            if (deltaY <= -swipeThreshold) {
                showNextImage();
            } else if (deltaY >= swipeThreshold) {
                showPreviousImage();
            } else {
                resetTouchPreview();
            }

            verticalGesture = false;
        }, { passive: true });

        document.addEventListener("keydown", (event) => {
            if (!lightbox.classList.contains("active")) return;

            if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                event.preventDefault();
                showNextImage();
            }

            if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                event.preventDefault();
                showPreviousImage();
            }

            if (event.key === "Escape") {
                closeLightbox();
            }
        });
    }

    // One shared project footer, including legacy Manager previews.
    function normalizeProjectFooter() {
        const footer = document.querySelector("footer");
        if (!footer) return;
        const socialRow = footer.querySelector("[data-dreamese-social='links']");
        const template = document.createElement("template");
        template.innerHTML = "<footer>\n        <div class=\"footer-left\">\n            <div class=\"footer-logo\">© DREAMESE STUDIO – Architecture &amp; Interior Design</div>\n            <a href=\"mailto:dreamese.studio@gmail.com\" class=\"footer-contact\">dreamese.studio@gmail.com - 09 4363 4758</a>\n        </div>\n    </footer>";
        footer.replaceChildren(...template.content.firstElementChild.childNodes);
        if (socialRow) footer.querySelector(".footer-left").append(socialRow);
    }


    // Shared enquiry form for every current and future project.
    function initDreameseLeads() {
        const section = document.querySelector('.project-contact');
        if (!section || section.querySelector('[data-dreamese-leads]')) return;
        const heading = section.querySelector('h2') || document.createElement('h2');
        if (!heading.textContent.trim()) heading.textContent = 'Trao đổi về công trình';
        const project = (document.querySelector('.story-content h1')?.textContent || document.title.split('–')[0] || 'Dreamese').trim().slice(0,150);
        const form = document.createElement('form');
        form.className = 'dreamese-lead-form';
        form.dataset.dreameseLeads = '1';
        form.method = 'post';
        form.acceptCharset = 'UTF-8';
        form.innerHTML = `
            <p class="lead-intro">Cùng Dreamese kiến tạo không gian của bạn.</p>
            <label>Dự án đang quan tâm<input name="project" readonly></label>
            <div class="lead-grid">
                <label>Họ và tên *<input name="customer" autocomplete="name" required maxlength="100" placeholder="Tên của bạn"></label>
                <label>Số điện thoại / Zalo *<input name="phone" type="tel" autocomplete="tel" required maxlength="25" placeholder="Số điện thoại"></label>
            </div>
            <label>Email<input name="email" type="email" autocomplete="email" maxlength="150" placeholder="Địa chỉ email (không bắt buộc)"></label>
            <label>Dịch vụ quan tâm<select name="service" required><option value="">Chọn dịch vụ</option><option>Thiết kế kiến trúc</option><option>Thiết kế nội thất</option><option>Thiết kế cải tạo</option><option>Thiết kế kiến trúc &amp; nội thất</option><option>Tư vấn khác</option></select></label>
            <label>Ngân sách dự kiến<input name="budget" maxlength="100" placeholder="Không bắt buộc"></label>
            <label>Nội dung yêu cầu<textarea name="message" rows="5" maxlength="3000" placeholder="Mong muốn của bạn về không gian sống..."></textarea></label>
            <input name="source" type="hidden">
            <div class="lead-honeypot" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
            <label class="lead-consent"><input name="consent" type="checkbox" value="yes" required><span>Tôi đồng ý để Dreamese lưu và sử dụng thông tin này nhằm liên hệ tư vấn. Thông tin không được hiển thị công khai.</span></label>
            <button type="submit" disabled>ĐANG KẾT NỐI…</button>
            <p class="lead-status" role="status" aria-live="polite"></p>
            <p class="lead-direct">Hoặc liên hệ trực tiếp: <a href="mailto:dreamese.studio@gmail.com">Email</a> · <a href="https://zalo.me/0943634758" target="_blank" rel="noopener">Zalo</a></p>`;
        form.elements.project.value = project;
        form.elements.source.value = location.origin + location.pathname;
        const submit = form.querySelector('button[type=submit]');
        const status = form.querySelector('.lead-status');
        let endpoint = '';
        section.replaceChildren(heading, form);
        const configURL = new URL('lead-config.json', 'https://dreamese.github.io/temp_site/');
        fetch(configURL, {cache:'no-store', signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(7000) : undefined})
            .then(r => r.ok ? r.json() : null)
            .then(cfg => {
                if (cfg && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(cfg.endpoint || '')) endpoint = cfg.endpoint;
            })
            .catch(() => {})
            .finally(() => {
                submit.disabled = false;
                submit.textContent = endpoint ? 'GỬI YÊU CẦU' : 'MỞ EMAIL ĐỂ GỬI';
                status.textContent = endpoint ? 'Sau khi gửi, trang xác nhận sẽ thông báo kết quả tiếp nhận.' : 'Gửi qua email: ứng dụng email sẽ mở nội dung đã điền; vui lòng bấm Gửi trong email.';
            });
        const validatePhone = () => {
            const phone = form.elements.phone;
            const digits = phone.value.replace(/\D/g,'');
            phone.setCustomValidity(!phone.value || (/^[+0-9().\s-]+$/.test(phone.value) && digits.length >= 8 && digits.length <= 15) ? '' : 'Vui lòng nhập số điện thoại hợp lệ (8–15 chữ số).');
        };
        form.elements.phone.addEventListener('input', validatePhone);
        form.addEventListener('submit', e => {
            validatePhone();
            if (!form.reportValidity()) { e.preventDefault(); return; }
            if (form.elements.website.value) { e.preventDefault(); return; }
            if (new URLSearchParams(location.search).has('preview') || window.self !== window.top) {
                e.preventDefault(); status.textContent = 'Đây là bản xem trước; yêu cầu chưa được gửi.'; return;
            }
            if (endpoint) {
                form.action = endpoint;
                submit.disabled = true;
                status.textContent = 'Đang chuyển đến trang xác nhận…';
                setTimeout(() => {submit.disabled = false;}, 5000);
                return;
            }
            e.preventDefault();
            const d = new FormData(form);
            const subject = '[DREAMESE] Yêu cầu tư vấn - ' + project;
            const body = ['Dự án: '+project, 'Họ tên: '+d.get('customer'), 'Điện thoại/Zalo: '+d.get('phone'), 'Email: '+d.get('email'), 'Dịch vụ: '+d.get('service'), 'Ngân sách: '+d.get('budget'), 'Nội dung: '+d.get('message'), 'Trang dự án: '+d.get('source')].join('\n');
            location.href = 'mailto:dreamese.studio@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
            status.textContent = 'Vui lòng bấm Gửi trong ứng dụng email. Website chưa xác nhận yêu cầu đã được gửi.';
        });
    }

    function init() {
        normalizeProjectFooter();
        // Project enquiry forms are intentionally disabled; retain CRM implementation for future activation.
        document.querySelectorAll('.project-contact').forEach(section => section.remove());
        document.querySelectorAll('nav a[href="#contact"]').forEach(link => link.setAttribute('href','index.html#contact'));
        renderPartner();
        initSlider();
        initLightbox();

        /* Hiện trang ngay khi DOM sẵn sàng, không chờ toàn bộ ảnh tải. */
        requestAnimationFrame(() => document.body.classList.add("loaded"));
    }

    async function bootstrapProjectPage() {
        if (await applySavedProjectPage()) return;

        watchProjectManagerUpdates();

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", init, { once: true });
        } else {
            init();
        }
    }

    bootstrapProjectPage().catch((error) => {
        console.warn("Không thể nạp bản project đã lưu:", error);

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", init, { once: true });
        } else {
            init();
        }
    });
})();

