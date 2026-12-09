from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app import ai


def test_complete_sends_model_and_messages(monkeypatch):
    fake = MagicMock()
    fake.chat.completions.create.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content="4"))]
    )
    monkeypatch.setattr(ai, "client", lambda: fake)

    messages = [{"role": "user", "content": "What is 2+2?"}]
    assert ai.complete(messages) == "4"
    fake.chat.completions.create.assert_called_once_with(model="openai/gpt-oss-120b", messages=messages)


def test_client_uses_openrouter(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    client = ai.client()
    assert str(client.base_url).startswith("https://openrouter.ai/api/v1")
    assert client.api_key == "test-key"


@pytest.mark.live
def test_live_two_plus_two():
    answer = ai.complete([{"role": "user", "content": "What is 2+2? Reply with just the number."}])
    assert "4" in answer
