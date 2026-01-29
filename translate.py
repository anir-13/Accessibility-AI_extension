from connectonion import llm_do

def translate(text: str, target_language: str):
    """
    Calls the LLM to translate `text` into `target_language`.
    """
    prompt = f"Translate the following text to {target_language}:\n\n{text}"
    result = llm_do(
        system_prompt=prompt,
        input=text,
        model='gpt-4o-mini'
    )
    return result
