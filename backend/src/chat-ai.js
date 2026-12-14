
export function mountChatAI(app) {
  app.post('/api/chat', async (req, res) => {
    try {
      const { messages } = req.body;

      if (!Array.isArray(messages) || !messages.length) {
        return res.status(400).json({
          error: 'Pesan tidak valid.'
        });
      }

      if (messages.length > 20 || messages.some(m =>
        !m ||
        !['user', 'assistant'].includes(m.role) ||
        typeof m.content !== 'string' ||
        m.content.length > 4000
      )) {
        return res.status(400).json({
          error: 'Format pesan tidak valid.'
        });
      }

      const apiKey = process.env.GROQ_API_KEY;

      if (!apiKey) {
        return res.status(503).json({
          error: 'GROQ_API_KEY belum dikonfigurasi.'
        });
      }

      const response = await fetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            model: process.env.GROQ_MODEL ||
              'openai/gpt-oss-20b',
            messages: [
              {
                role: 'system',
                content: `Kamu adalah PadiTrace AI Assistant.
                Jawab dalam bahasa Indonesia yang ramah
                dan profesional. Bantu pengguna mengenai
                beras lokal, pertanian, blockchain,
                MetaMask, verifikasi komunitas,
                analisis foto dan pelacakan produk.
                Jangan mengarang status batch.
                Jangan meminta API key atau private key.`
              },
              ...messages
            ],
            temperature: 0.5,
            max_completion_tokens: 2048
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        return res.status(502).json({
          error: `Groq API error: HTTP ${response.status}`
        });
      }

      const reply = data.choices?.[0]?.message?.content;

      if (!reply) {
        return res.status(502).json({
          error: 'AI tidak memberikan jawaban.'
        });
      }

      return res.json({ reply });

    } catch (error) {
      console.error('Chat AI:', error.name);

      return res.status(500).json({
        error: 'Gagal terhubung dengan Groq AI.'
      });
    }
  });
}
