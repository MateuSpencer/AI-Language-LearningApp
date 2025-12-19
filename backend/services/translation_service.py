"""
DeepL Translation Service
Handles text translation between languages
"""
import os
import httpx
from typing import List, Optional
from dotenv import load_dotenv

load_dotenv()

DEEPL_API_KEY = os.getenv("DEEPL_API_KEY", "")
# DeepL Free API uses a different endpoint
DEEPL_BASE_URL = "https://api-free.deepl.com/v2"


async def translate_text(
    text: str,
    source_lang: str,
    target_lang: str
) -> Optional[str]:
    """
    Translate a single text string using DeepL API.
    """
    if not DEEPL_API_KEY:
        raise ValueError("DEEPL_API_KEY is not set in .env file")
    
    if not text.strip():
        return ""
    
    headers = {
        "Authorization": f"DeepL-Auth-Key {DEEPL_API_KEY}",
        "Content-Type": "application/json"
    }
    
    # DeepL uses uppercase language codes
    payload = {
        "text": [text],
        "source_lang": source_lang.upper(),
        "target_lang": target_lang.upper()
    }
    
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            f"{DEEPL_BASE_URL}/translate",
            headers=headers,
            json=payload
        )
        
        if response.status_code == 200:
            translations = response.json().get("translations", [])
            if translations:
                return translations[0].get("text", "")
        else:
            print(f"Translation failed: {response.text}")
    
    return None


async def translate_sentences(
    sentences: List[str],
    source_lang: str,
    target_lang: str
) -> List[str]:
    """
    Translate multiple sentences. Returns list of translations in same order.
    Batches requests to be efficient with API calls.
    """
    if not DEEPL_API_KEY:
        raise ValueError("DEEPL_API_KEY is not set in .env file")
    
    if not sentences:
        return []
    
    # Filter out empty sentences but keep track of indices
    non_empty = [(i, s) for i, s in enumerate(sentences) if s.strip()]
    if not non_empty:
        return [""] * len(sentences)
    
    headers = {
        "Authorization": f"DeepL-Auth-Key {DEEPL_API_KEY}",
        "Content-Type": "application/json"
    }
    
    # DeepL can handle multiple texts in one request
    texts_to_translate = [s for _, s in non_empty]
    
    payload = {
        "text": texts_to_translate,
        "source_lang": source_lang.upper(),
        "target_lang": target_lang.upper()
    }
    
    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(
            f"{DEEPL_BASE_URL}/translate",
            headers=headers,
            json=payload
        )
        
        if response.status_code == 200:
            translations_data = response.json().get("translations", [])
            translated_texts = [t.get("text", "") for t in translations_data]
            
            # Rebuild the full list with empty strings in original positions
            result = [""] * len(sentences)
            for (original_idx, _), translated in zip(non_empty, translated_texts):
                result[original_idx] = translated
            
            return result
        else:
            print(f"Batch translation failed: {response.text}")
            return [""] * len(sentences)


async def translate_subtitles(
    subtitles: List[dict],
    source_lang: str,
    target_lang: str
) -> List[dict]:
    """
    Translate all subtitle texts and add translations to each subtitle entry.
    """
    if not subtitles:
        return subtitles
    
    # Extract all texts
    texts = [sub.get("text", "") for sub in subtitles]
    
    # Translate in batch
    print(f"Translating {len(texts)} sentences from {source_lang} to {target_lang}...")
    translations = await translate_sentences(texts, source_lang, target_lang)
    
    # Add translations back to subtitles
    for subtitle, translation in zip(subtitles, translations):
        subtitle["translation"] = translation
    
    return subtitles


def get_word_translation(word: str, source_lang: str, target_lang: str) -> str:
    """
    Synchronous word translation for the word popup feature.
    Uses a synchronous HTTP client for simplicity in non-async contexts.
    """
    if not DEEPL_API_KEY:
        return ""
    
    if not word.strip():
        return ""
    
    import httpx
    
    headers = {
        "Authorization": f"DeepL-Auth-Key {DEEPL_API_KEY}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "text": [word],
        "source_lang": source_lang.upper(),
        "target_lang": target_lang.upper()
    }
    
    try:
        with httpx.Client(timeout=10.0) as client:
            response = client.post(
                f"{DEEPL_BASE_URL}/translate",
                headers=headers,
                json=payload
            )
            
            if response.status_code == 200:
                translations = response.json().get("translations", [])
                if translations:
                    return translations[0].get("text", "")
    except Exception as e:
        print(f"Word translation error: {e}")
    
    return ""
