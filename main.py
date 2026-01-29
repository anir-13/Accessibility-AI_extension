from fastapi import FastAPI
from pydantic import BaseModel
from translate import translate as translate_text  # import with alias

app = FastAPI()


@app.get("/")
def read_root():
    return {"message": "Hello from FastAPI!"}


# Request model for translation
class TranslationRequest(BaseModel):
    text: str
    target_language: str


# Translation endpoint
@app.post("/translate")
def translate_endpoint(request: TranslationRequest):
    """
    Calls the translation function from translate.py
    """
    translated_text = translate_text(request.text, request.target_language)
    
    return {"original_text": request.text, "translated_text": translated_text}
