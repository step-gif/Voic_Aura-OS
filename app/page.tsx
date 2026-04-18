'use client';

import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';

export default function Home() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'բոլորը' | 'ակտիվ' | 'ավարտված'>('ակտիվ');
  
  // ՁԱՅՆԱԳՐՄԱՆ ՓՈՓՈԽԱԿԱՆՆԵՐ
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

  const markAsDone = async (id: string) => {
    const { error } = await supabase.from('tasks').update({ status: 'կատարված' }).eq('id', id);
    if (!error) setTasks(tasks.map(task => task.id === id ? { ...task, status: 'կատարված' } : task));
  };

  const deleteTask = async (id: string) => {
    const confirmDelete = window.confirm("Վստա՞հ եք, որ ցանկանում եք ջնջել այս առաջադրանքը:");
    if (!confirmDelete) return;
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (!error) setTasks(tasks.filter(task => task.id !== id));
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  // --- ՁԱՅՆԱԳՐՄԱՆ ՏՐԱՄԱԲԱՆՈՒԹՅՈՒՆԸ ---
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await sendAudioToServer(audioBlob);
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Խոսափողի սխալ:", err);
      alert("Խնդրում ենք թույլատրել խոսափողի հասանելիությունը բրաուզերում:");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }
  };

  const sendAudioToServer = async (blob: Blob) => {
    setIsProcessing(true);
    const formData = new FormData();
    formData.append('audio', blob, 'audio.webm');
    
    try {
      const res = await fetch('/api/voice', { method: 'POST', body: formData });
      if (res.ok) {
        await fetchTasks(); // Թարմացնում ենք ցուցակը
      } else {
        const errData = await res.json();
        alert("Սխալ. " + (errData.error || "Չհաջողվեց վերլուծել ձայնը:"));
      }
    } catch (error) {
      console.error("Սերվերի սխալ:", error);
    }
    setIsProcessing(false);
  };
  // -------------------------------------

  const filteredAndSortedTasks = tasks
    .filter((task) => {
      if (activeTab === 'ակտիվ') return task.status !== 'կատարված';
      if (activeTab === 'ավարտված') return task.status === 'կատարված';
      return true;
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'կատարված' ? 1 : -1;
      const priorityOrder: Record<string, number> = { 'բարձր': 1, 'միջին': 2, 'ցածր': 3 };
      const pA = priorityOrder[a.priority] || 4;
      const pB = priorityOrder[b.priority] || 4;
      return pA - pB;
    });

  return (
    <main className="min-h-screen bg-gray-50/50 p-6 md:p-12 font-sans">
      <div className="max-w-5xl mx-auto">
        
        {/* Վերնագիր և Ձայնային Կոճակ */}
        <div className="mb-12 text-center">
          <h1 className="text-4xl font-extrabold text-gray-900 mb-4 tracking-tight">
            Ձայնային <span className="text-indigo-600">Task Manager</span>
          </h1>
          
          <div className="flex flex-col items-center justify-center mt-8">
            <button
              onMouseDown={startRecording}
              onMouseUp={stopRecording}
              onTouchStart={startRecording}
              onTouchEnd={stopRecording}
              disabled={isProcessing}
              className={`inline-flex items-center justify-center w-28 h-28 rounded-full shadow-lg transition-all duration-200 select-none ${
                isRecording 
                  ? 'bg-red-500 scale-110 shadow-red-200 animate-pulse' 
                  : isProcessing 
                    ? 'bg-gray-400 cursor-not-allowed' 
                    : 'bg-indigo-600 hover:scale-105 shadow-indigo-200 cursor-pointer'
              }`}
            >
              {isProcessing ? (
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-white"></div>
              ) : (
                <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"></path></svg>
              )}
            </button>
            <p className={`mt-4 font-medium ${isRecording ? 'text-red-500' : isProcessing ? 'text-indigo-500' : 'text-gray-500'}`}>
              {isRecording ? 'Լսում եմ... (բաց թողեք ավարտելու համար)' : isProcessing ? 'Արհեստական Բանականությունը վերլուծում է...' : 'Սեղմեք և պահեք՝ խոսելու համար'}
            </p>
          </div>
        </div>

        <hr className="border-gray-200 mb-8" />

        {/* Կառավարման վահանակ (Ֆիլտրեր) */}
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <div className="flex items-center gap-3 bg-white p-1.5 rounded-xl border border-gray-200 shadow-sm">
            {(['ակտիվ', 'ավարտված', 'բոլորը'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all duration-200 capitalize ${
                  activeTab === tab 
                    ? 'bg-indigo-50 text-indigo-700 shadow-sm ring-1 ring-indigo-100' 
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                {tab === 'ակտիվ' ? '🔥 Ակտիվ' : tab === 'ավարտված' ? '✅ Ավարտված' : '📋 Բոլորը'}
              </button>
            ))}
          </div>
          <span className="bg-white border border-gray-200 text-gray-600 py-2 px-4 rounded-xl text-sm font-medium shadow-sm">
            Ընդամենը այս ցանկում՝ <span className="font-bold text-indigo-600">{filteredAndSortedTasks.length}</span>
          </span>
        </div>
        
        {/* Առաջադրանքների Ցանկ */}
        <div>
          {isLoading ? (
            <div className="text-center py-10">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto"></div>
            </div>
          ) : filteredAndSortedTasks.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-300 shadow-sm">
              <p className="text-gray-500 text-lg">Այս բաժնում առաջադրանքներ չկան:</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAndSortedTasks.map((task) => {
                const isDone = task.status === 'կատարված';
                return (
                  <div key={task.id} className={`p-6 rounded-2xl border transition-all duration-300 flex flex-col justify-between ${isDone ? 'bg-gray-50 border-gray-200 opacity-60 grayscale-[50%]' : 'bg-white border-gray-100 shadow-sm hover:shadow-md hover:-translate-y-1'}`}>
                    <div className="flex justify-between items-start mb-4 gap-3">
                      <h3 className={`font-semibold text-lg leading-snug ${isDone ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{task.title}</h3>
                      {!isDone && (
                        <span className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium tracking-wide ${task.priority === 'բարձր' ? 'bg-red-50 text-red-600 border border-red-100' : task.priority === 'միջին' ? 'bg-amber-50 text-amber-600 border border-amber-100' : 'bg-emerald-50 text-emerald-600 border border-emerald-100'}`}>
                          {task.priority}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center text-sm text-gray-500 gap-4 mt-auto pt-4 border-t border-gray-100 mb-4">
                      <span className="flex items-center gap-1.5"><svg className="w-4 h-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> {task.estimated_minutes} րոպե</span>
                      <span className="flex items-center gap-1.5"><svg className="w-4 h-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg> {task.due_date}</span>
                    </div>
                    <div className="flex gap-2">
                      {!isDone && (
                        <button onClick={() => markAsDone(task.id)} className="flex-1 flex justify-center items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 py-2 rounded-xl text-sm font-medium transition-colors">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>Ավարտել
                        </button>
                      )}
                      <button onClick={() => deleteTask(task.id)} className={`${isDone ? 'w-full' : 'w-auto px-4'} flex justify-center items-center gap-2 bg-red-50 hover:bg-red-100 text-red-600 py-2 rounded-xl text-sm font-medium transition-colors`} title="Ջնջել">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg> {isDone && "Ջնջել"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}