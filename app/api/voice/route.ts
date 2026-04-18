import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const audioFile = formData.get('audio') as Blob;
    const userId = formData.get('user_id') as string;

    if (!audioFile) return NextResponse.json({ error: 'Ձայնային ֆայլը բացակայում է' }, { status: 400 });

    const groqApiKey = process.env.GROQ_API_KEY;

    // ՓՈՒԼ 1: Speech-to-Text (Groq Whisper)
    const groqFormData = new FormData();
    groqFormData.append('file', audioFile, 'audio.webm');
    groqFormData.append('model', 'whisper-large-v3');
    groqFormData.append('language', 'hy');

    const groqResponse = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${groqApiKey}` },
      body: groqFormData
    });
    const { text: transcribedText } = await groqResponse.json();

    // ՓՈՒԼ 2: Թարմացված AI Վերլուծություն (Մանրամասն և Ժամանակով)
    const systemPrompt = `
      Դու պրոֆեսիոնալ Architect և Interior Designer-ի անձնական օգնականն ես:
      Քո նպատակն է ստեղծել ՄԱՆՐԱՄԱՍՆ և կառուցվածքային առաջադրանքի քարտ:
      
      Վերադարձրու ՄԻԱՅՆ JSON այս ձևաչափով.
      {
        "title": "Հակիրճ և դիպուկ վերնագիր",
        "description": "Գրիր մանրամասն բացատրություն: Օգտագործիր կետեր (bullets), եթե կան քայլեր: Ավելացրու մասնագիտական շեշտադրումներ դիզայնի կամ շինարարության վերաբերյալ",
        "priority": "բարձր" կամ "միջին" կամ "ցածր",
        "estimated_minutes": Թիվ (օրինակ՝ 60),
        "due_date": "YYYY-MM-DD" (եթե չի նշվում՝ այսօրվա ամսաթիվը),
        "due_time": "HH:MM" (եթե օգտատերը նշում է կոնկրետ ժամ, օրինակ՝ 'ժամը 5-ին', դիր 17:00, եթե չկա՝ null)
      }
    `;

    const llmResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${groqApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: transcribedText }],
        response_format: { type: "json_object" }
      })
    });

    const llmData = await llmResponse.json();
    const taskData = JSON.parse(llmData.choices[0].message.content);

    // ՓՈՒԼ 3: Պահպանում Supabase-ում
    const { data, error } = await supabase
      .from('tasks')
      .insert([{
        title: taskData.title,
        description: taskData.description,
        priority: taskData.priority,
        estimated_minutes: taskData.estimated_minutes,
        due_date: taskData.due_date,
        due_time: taskData.due_time, // Նոր դաշտ
        creator_id: userId,
        status: 'չսկսված'
      }])
      .select();

    if (error) throw error;
    return NextResponse.json({ success: true, task: data[0] });

  } catch (error: any) {
    console.error(error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}