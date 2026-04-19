import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const audioFile = formData.get('audio') as Blob;
    const userId = formData.get('user_id') as string | null; 

    const groqApiKey = process.env.GROQ_API_KEY;

    // 1. Whisper STT - Հայերենի բարելավված հուշում
    const groqFormData = new FormData();
    groqFormData.append('file', audioFile, 'audio.webm');
    groqFormData.append('model', 'whisper-large-v3');
    groqFormData.append('language', 'hy');
    groqFormData.append('prompt', 'Աուրա, նախագիծ, բյուջե, եկամուտ, դիզայն, հանդիպում, շտապ, հիշեցրու ժամը, նկարագրություն:');

    const sttRes = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${groqApiKey}` },
      body: groqFormData
    });
    const { text: transcribedText } = await sttRes.json();

    // 2. Llama 3.3 - Սրբագրիչ և Բիզնես Ստրատեգ
    const systemPrompt = `
      Դու Aura OS-ն ես: Վերլուծիր հայերեն տեքստը և ստեղծիր JSON:
      ԿԱՆՈՆՆԵՐ:
      - Description: Ստեղծիր մանրամասն և գրագետ նկարագրություն հայերենով:
      - project_name: Նախագծի անունը (եթե կա):
      - estimated_revenue: Գումարը (եթե կա):
      - due_time: Եթե ժամ է նշվում, դիր HH:MM ֆորմատով:
      - Work_type: "Main" կամ "Side":
      - Sub_steps: 3 պրոֆեսիոնալ քայլ:

      JSON:
      {
        "title": "...", "description": "...", "category": "Work",
        "project_name": "...", "estimated_revenue": 0,
        "sub_steps": ["...", "...", "..."], "focus_level": 1,
        "due_date": "YYYY-MM-DD", "due_time": "HH:MM", "work_type": "Main",
        "assignee": "Ինձ", "frequency": "once"
      }
    `;

    const llmRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${groqApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: transcribedText }],
        response_format: { type: "json_object" }
      })
    });

    const llmData = await llmRes.json();
    const taskData = JSON.parse(llmData.choices[0].message.content);

    // 3. Անվտանգ Պահպանում
    const { data, error } = await supabase.from('tasks').insert([{
      ...taskData,
      status: 'չսկսված',
      creator_id: userId
    }]).select();

    if (error) throw error;
    return NextResponse.json({ success: true, task: data[0] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}