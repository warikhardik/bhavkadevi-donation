
let currentLanguage = "en";

function toggleLanguage() {

    currentLanguage = currentLanguage === "en" ? "mr" : "en";

    // Translate all website text
    document.querySelectorAll("[data-en]").forEach(element => {

        const translation = element.getAttribute(
            currentLanguage === "en" ? "data-en" : "data-mr"
        );

        if (translation !== null) {
            element.textContent = translation;
        }

    });

    // Translate input placeholders
    document.querySelectorAll("[data-placeholder-en]").forEach(element => {

        element.placeholder = currentLanguage === "en"
            ? element.getAttribute("data-placeholder-en")
            : element.getAttribute("data-placeholder-mr");

    });

    // Update language button
    document.getElementById("languageBtn").textContent =
        currentLanguage === "en" ? "मराठी" : "English";

    // Update HTML language
    document.documentElement.lang = currentLanguage;

 // Update temporary receipt download button
const receiptButton = document.getElementById(
    "temporaryReceiptButton"
);

if (receiptButton) {
    receiptButton.textContent = currentLanguage === "mr"
        ? "📄 तात्पुरती देणगी पोचपावती डाउनलोड करा"
        : "📄 Download Temporary Donation Receipt";
}
}


// ==========================================
// BHAVKADEVI - WEBSITE PROBLEM REPORTING
// ==========================================

const REPORT_SCRIPT_URL =
    "https://script.google.com/macros/s/AKfycbx3U5l1w7LkV7JkAhDhlYNKeuantxDnkazjmKUKCyCTW7lKv4mHjNxuF3miFjZ52sJX6w/exec";

const problemReportForm =
    document.getElementById("problemReportForm");

if (problemReportForm) {

    problemReportForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const name = problemReportForm.elements["name"].value.trim();
        const phone = problemReportForm.elements["phone"].value.trim();
        const description =
            problemReportForm.elements["description"].value.trim();

        const messageElement =
            document.getElementById("problemReportMessage");

        const submitButton =
            problemReportForm.querySelector('button[type="submit"]');

        const isMarathi = currentLanguage === "mr";

        function reportMessage(english, marathi, color) {
            messageElement.textContent =
                isMarathi ? marathi : english;

            messageElement.style.color = color;
        }

        if (name.length < 2 || name.length > 80) {
            reportMessage(
                "Please enter a valid name.",
                "कृपया योग्य नाव टाका.",
                "red"
            );
            return;
        }

        if (!/^[6-9]\d{9}$/.test(phone)) {
            reportMessage(
                "Please enter a valid 10-digit mobile number.",
                "कृपया योग्य १० अंकी मोबाईल क्रमांक टाका.",
                "red"
            );
            return;
        }

        if (description.length < 10 || description.length > 2000) {
            reportMessage(
                "Description must contain 10 to 2000 characters.",
                "वर्णन १० ते २००० अक्षरांच्या दरम्यान असावे.",
                "red"
            );
            return;
        }

        if (problemReportForm.elements["website"].value.trim() !== "") {
            return;
        }

        try {

            submitButton.disabled = true;

            submitButton.textContent = isMarathi
                ? "पाठवत आहे..."
                : "Submitting...";

            reportMessage(
                "Please wait. Sending your report...",
                "कृपया थांबा. आपली तक्रार पाठवली जात आहे...",
                "#9b6b16"
            );

            const reportData = {
                type: "problemReport",
                name: name,
                phone: phone,
                description: description,
                language: currentLanguage,
                website: ""
            };

            const response = await fetch(REPORT_SCRIPT_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "text/plain;charset=utf-8"
                },
                body: JSON.stringify(reportData),
                redirect: "follow"
            });

            if (!response.ok) {
                throw new Error("Server connection failed.");
            }

            const result = await response.json();

            if (!result.success) {
                throw new Error(result.message || "Report submission failed.");
            }

            reportMessage(
                "Your problem report has been sent successfully. Thank you!",
                "आपली तक्रार यशस्वीरित्या पाठवली आहे. धन्यवाद!",
                "green"
            );

            problemReportForm.reset();

        } catch (error) {

            console.error("Problem Report Error:", error);

            reportMessage(
                "Unable to send your report. Please try again later.",
                "तक्रार पाठवता आली नाही. कृपया पुन्हा प्रयत्न करा.",
                "red"
            );

        } finally {

            submitButton.disabled = false;

            submitButton.textContent = isMarathi
                ? "तक्रार पाठवा"
                : "Submit Report";

        }

    });

}


// ==========================================
// WEBSITE SCROLL REVEAL ANIMATION
// MOBILE + DESKTOP + STAGGERED CARDS
// ==========================================

(function () {

    function initializeRevealAnimation() {

        const elements = document.querySelectorAll(
            ".section h2, .about p, .about h3, .event-card, .purpose-card, .donate-box, .contact-box, .developer-info, .problem-report-box"
        );

        // Show everything if IntersectionObserver is unsupported
        if (!("IntersectionObserver" in window)) {
            elements.forEach(element => {
                element.classList.add("visible");
            });
            return;
        }

        // Add reveal class
        elements.forEach(element => {
            element.classList.add("reveal");
        });

        // Stagger cards within each group
        const cardGroups = [
            ".event-card",
            ".purpose-card",
            ".contact-box"
        ];

        cardGroups.forEach(selector => {

            document.querySelectorAll(selector).forEach((card, index) => {
                card.style.transitionDelay = (index * 0.15) + "s";
            });

        });

       // Observe elements while scrolling
const observer = new IntersectionObserver(function (entries) {

    entries.forEach(entry => {

        if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
        }

    });

}, {
    root: null,
    threshold: 0.01,
    rootMargin: "0px 0px 100px 0px"
});

        // Start observing all elements
        elements.forEach(element => {
            observer.observe(element);
        });

    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initializeRevealAnimation);
    } else {
        initializeRevealAnimation();
    }

})();
