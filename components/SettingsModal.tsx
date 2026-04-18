// components/SettingsModal.tsx
'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
}

export default function SettingsModal({ isOpen, onClose, userId }: SettingsModalProps) {
  const [chatId, setChatId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const [message, setMessage] = useState({ text: '', type: '' });

  // Երբ մոդալը բացվում է, բեռնում ենք օգտատիրոջ ընթացիկ Chat ID-ն
  useEffect(() => {
    if (isOpen && userId) {
      fetchProfile();
    }
  }, [isOpen, userId]);

  const fetchProfile = async () => {
    setIsFetching(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('telegram_chat_id')
      .eq('id', userId)
      .single();

    if (data && data.telegram_chat_id) {
      setChatId(data.telegram_chat_id);
    }
    setIsFetching(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage({ text: '', type: '' });

    try {
      // UPSERT հրամանը կամ կստեղծի նոր տող, կամ կթարմացնի եղածը
      const { error } = await supabase
        .from('profiles')
        .upsert({ 
          id: userId, 
          telegram_chat_id: chatId,
          updated_at: new Date().toISOString()
        });

      if (error) throw error;
      
      setMessage({ text: 'Կարգավորումները հաջողությամբ պահպանվեցին', type: 'success' });
      setTimeout(() => onClose(), 2000); // 2 վայրկյանից ավտոմատ փակում ենք պատուհանը
    } catch (error) {
      setMessage({ text: 'Սխալ առաջացավ պահպանելիս', type: 'error' });
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 font-sans">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden transform transition-all">
        
        <div className="flex justify-between items-center p-5 border-b border-gray-100">
          <h2 className="text-xl font-semibold text-gray-800">Պրոֆիլի Կարգավորումներ</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Telegram Chat ID
            </label>
            {isFetching ? (
              <div className="h-10 bg-gray-100 animate-pulse rounded-lg"></div>
            ) : (
              <input
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="Օրինակ՝ 123456789"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
              />
            )}
            <p className="mt-2 text-xs text-gray-500">
              Ձեր ID-ն իմանալու համար Telegram-ում որոնեք <b>@userinfobot</b>, սեղմեք Start և պատճենեք ստացված թվերը:
            </p>
          </div>

          {message.text && (
            <div className={`p-3 rounded-lg text-sm ${message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              {message.text}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              Չեղարկել
            </button>
            <button
              type="submit"
              disabled={isLoading || isFetching}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {isLoading ? 'Պահպանվում է...' : 'Պահպանել'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}