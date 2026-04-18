'use client';

import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';

export default function Home() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'ակտիվ' | 'ավարտված' | 'բոլորը'>('ակտիվ');
  
  // Խմբագրման վիճակ
  const [editingTask, setEditingTask] = useState<any>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const fetchTasks = async () => {
    setIsLoading(true);
    const { data } = await supabase.from('tasks').select('*').order('created_at', { ascending: false });
    if (data) setTasks(data);
    setIsLoading(false);
  };

  useEffect(() => { fetchTasks(); }, []);

  // Ձայնագրման ֆունկցիաներ (նույնը)
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      mediaRecorder.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await sendAudioToServer(audioBlob);
      };
      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) { alert("Խնդրում ենք միացնել խոսափողը"); }
  };

  const stopRecording = () => { if (mediaRecorderRef.current) { mediaRecorderRef.current.stop(); setIsRecording(false); } };

  const sendAudioToServer = async (blob: Blob) => {
    setIsProcessing(true);
    const formData = new FormData();
    formData.append('audio', blob);
    await fetch('/api/voice', { method: 'POST', body: formData });
    await fetchTasks();
    setIsProcessing(false);
  };

  // ԳՈՐԾՈՂՈՒԹՅՈՒՆՆԵՐ
  const markAsDone = async (id: string) => {
    await supabase.from('tasks').update({ status: 'կատարված' }).eq('id', id);
    fetchTasks();
  };

  const deleteTask = async (id: string) => {
    if (confirm("Վստա՞հ եք, որ ուզում եք ջնջել այս առաջադրանքը:")) {
      await supabase.from('tasks').delete().eq('id', id);
      fetchTasks();
    }
  };

  const saveEdit = async () => {
    if (!editingTask) return;
    const { error } = await supabase.from('tasks').update({
      title: editingTask.title,
      description: editingTask.description,
      priority: editingTask.priority,
      due_date: editingTask.due_date,
      due_time: editingTask.due_time,
      estimated_minutes: editingTask.estimated_minutes
    }).eq('id', editingTask.id);
    
    if (!error) {
      setEditingTask(null);
      fetchTasks();
    }
  };

  const filteredTasks = tasks.filter(t => 
    activeTab === 'ակտիվ' ? t.status !== 'կատարված' : activeTab === 'ավարտված' ? t.status === 'կատարված' : true
  );

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-10 font-sans text-slate-900">
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-col items-center mb-10">
          <h1 className="text-3xl font-black mb-6 uppercase tracking-tight text-slate-800">
            HY <span className="text-indigo-600">Workflow</span>
          </h1>
          
          <button 
            onMouseDown={startRecording} onMouseUp={stopRecording}
            className={`w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-xl ${isRecording ? 'bg-red-500 scale-110 animate-pulse' : 'bg-indigo-600 hover:bg-indigo-700'}`}
          >
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"></path></svg>
          </button>
          <p className="mt-3 text-sm font-bold text-slate-400">{isRecording ? 'ԼՍՈՒՄ ԵՄ...' : isProcessing ? 'ՄՇԱԿՈՒՄ...' : 'ՊԱՀԵՔ ՁԱՅՆԱԳՐԵԼՈՒ ՀԱՄԱՐ'}</p>
        </header>

        <div className="flex gap-4 mb-8 overflow-x-auto pb-2">
          {['ակտիվ', 'ավարտված', 'բոլորը'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab as any)} className={`px-5 py-2 rounded-full text-xs font-black uppercase tracking-widest transition-all ${activeTab === tab ? 'bg-indigo-600 text-white shadow-lg' : 'bg-white text-slate-400 border'}`}>
              {tab}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTasks.map(task => (
            <div key={task.id} className="group bg-white rounded-3xl p-6 border border-slate-100 shadow-sm hover:shadow-xl transition-all relative">
              <div className="flex justify-between items-start mb-4">
                <span className={`text-[10px] font-black px-2 py-1 rounded-md uppercase ${task.priority === 'բարձր' ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-500'}`}>
                  {task.priority}
                </span>
                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => setEditingTask(task)} className="p-2 bg-slate-50 hover:bg-indigo-50 text-slate-400 hover:text-indigo-600 rounded-lg">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                  </button>
                  <button onClick={() => deleteTask(task.id)} className="p-2 bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                  </button>
                </div>
              </div>
              
              <h3 className="font-bold text-lg mb-2 leading-tight">{task.title}</h3>
              <p className="text-slate-500 text-sm mb-6 line-clamp-3">{task.description}</p>

              <div className="flex flex-wrap gap-3 mt-auto pt-4 border-t border-slate-50 text-[11px] font-bold text-slate-400">
                <div className="flex items-center gap-1">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                  {task.due_date}
                </div>
                {task.due_time && (
                  <div className="flex items-center gap-1 text-indigo-500">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    ԺԱՄԸ՝ {task.due_time.substring(0,5)}
                  </div>
                )}
                {task.status !== 'կատարված' && (
                  <button onClick={() => markAsDone(task.id)} className="ml-auto text-indigo-600 hover:text-indigo-800">ԱՎԱՐՏԵԼ</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* EDIT MODAL */}
      {editingTask && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-xl font-black mb-6 uppercase tracking-tight">Խմբագրել</h2>
            <div className="space-y-4">
              <input type="text" value={editingTask.title} onChange={e => setEditingTask({...editingTask, title: e.target.value})} className="w-full p-3 rounded-xl border font-bold" placeholder="Վերնագիր" />
              <textarea value={editingTask.description} onChange={e => setEditingTask({...editingTask, description: e.target.value})} className="w-full p-3 rounded-xl border text-sm h-32" placeholder="Նկարագրություն" />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">Ամսաթիվ</label>
                  <input type="date" value={editingTask.due_date} onChange={e => setEditingTask({...editingTask, due_date: e.target.value})} className="w-full p-2 rounded-xl border text-sm" />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase">Ժամը</label>
                  <input type="time" value={editingTask.due_time || ''} onChange={e => setEditingTask({...editingTask, due_time: e.target.value})} className="w-full p-2 rounded-xl border text-sm" />
                </div>
              </div>
            </div>
            <div className="flex gap-3 mt-8">
              <button onClick={() => setEditingTask(null)} className="flex-1 py-3 font-bold text-slate-400">ՉԵՂԱՐԿԵԼ</button>
              <button onClick={saveEdit} className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-100">ՊԱՀՊԱՆԵԼ</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}