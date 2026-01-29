async function translateText(text, target_language) {
    try {
      const response = await fetch("http://localhost:8080/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ text, target_language })
      });
      const data = await response.json();
      return data.translated_text;
    } catch (err) {
      console.error("Translation error:", err);
      return text; // fallback
    }
  }
  
  // Example usage: replace selected text with translation
  document.addEventListener("mouseup", async () => {
    const selection = window.getSelection().toString();
    if (!selection) return;
  
    const translated = await translateText(selection, "english");
    console.log("Translated:", translated);
    // You can also replace text on page or show popup
  });
  