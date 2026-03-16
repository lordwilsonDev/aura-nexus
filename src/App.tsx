/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useMemo } from 'react';
import { 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  orderBy,
  limit,
  getDoc
} from 'firebase/firestore';
import { 
  LayoutDashboard, 
  PlusCircle, 
  History, 
  BrainCircuit, 
  LogOut, 
  TrendingUp, 
  TrendingDown, 
  DollarSign,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Trash2,
  MessageSquare,
  Sparkles,
  Loader2
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell 
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { format, startOfMonth, endOfMonth, isWithinInterval, parseISO } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { auth, db, signInWithGoogle, logout } from './firebase';
import { Transaction, UserProfile } from './types';
import { GoogleGenAI } from "@google/genai";

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddingTransaction, setIsAddingTransaction] = useState(false);
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        setLoading(false);
        setProfile(null);
        setTransactions([]);
      }
    });
    return unsubscribe;
  }, []);

  // Profile & Transactions Listener
  useEffect(() => {
    if (!user) return;

    // Fetch Profile
    const profileRef = doc(db, 'users', user.uid);
    const unsubProfile = onSnapshot(profileRef, (docSnap) => {
      if (docSnap.exists()) {
        setProfile(docSnap.data() as UserProfile);
      } else {
        // Initialize profile
        const newProfile: UserProfile = {
          uid: user.uid,
          displayName: user.displayName || 'User',
          email: user.email || '',
          currency: 'USD',
          createdAt: new Date().toISOString(),
          monthlyBudget: 2000
        };
        setDoc(profileRef, newProfile);
      }
    });

    // Fetch Transactions
    const q = query(
      collection(db, 'transactions'),
      where('uid', '==', user.uid),
      orderBy('date', 'desc')
    );
    const unsubTransactions = onSnapshot(q, (snapshot) => {
      const txs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(txs);
      setLoading(false);
    });

    return () => {
      unsubProfile();
      unsubTransactions();
    };
  }, [user]);

  // AI Insights
  const getAiAdvice = async () => {
    if (!user || transactions.length === 0) return;
    setIsAiLoading(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const summary = transactions.slice(0, 20).map(t => 
        `${t.date}: ${t.type === 'income' ? '+' : '-'}$${t.amount} (${t.category}) - ${t.description}`
      ).join('\n');

      const prompt = `You are Aurex, a highly intelligent financial advisor. 
      Analyze the following recent transactions and provide 3 concise, actionable financial insights or forecasts for the user. 
      Focus on spending patterns, potential savings, and a brief forecast for next month.
      Keep it professional, encouraging, and brief.
      
      Transactions:
      ${summary}`;

      const result = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt
      });
      setAiInsight(result.text || "I'm still analyzing your data. Check back soon!");
    } catch (error) {
      console.error("AI Error:", error);
      setAiInsight("Unable to connect to Aurex AI right now. Please try again later.");
    } finally {
      setIsAiLoading(false);
    }
  };

  // Calculations
  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);

    const currentMonthTxs = transactions.filter(t => {
      const d = parseISO(t.date);
      return isWithinInterval(d, { start: monthStart, end: monthEnd });
    });

    const income = currentMonthTxs.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
    const expenses = currentMonthTxs.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
    const balance = income - expenses;

    // Category breakdown for chart
    const categories: Record<string, number> = {};
    currentMonthTxs.filter(t => t.type === 'expense').forEach(t => {
      categories[t.category] = (categories[t.category] || 0) + t.amount;
    });

    const chartData = Object.entries(categories).map(([name, value]) => ({ name, value }));

    return { income, expenses, balance, chartData };
  }, [transactions]);

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
        >
          <Loader2 className="w-8 h-8 text-emerald-600" />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={signInWithGoogle} />;
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 font-sans">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white">
              <Wallet className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Aurex AI</h1>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium">{user.displayName}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <button 
              onClick={logout}
              className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-600"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Stats & Charts */}
          <div className="lg:col-span-8 space-y-8">
            
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <StatCard 
                title="Total Balance" 
                value={stats.balance} 
                icon={<Wallet className="w-5 h-5" />}
                color="emerald"
              />
              <StatCard 
                title="Monthly Income" 
                value={stats.income} 
                icon={<ArrowUpRight className="w-5 h-5" />}
                color="blue"
              />
              <StatCard 
                title="Monthly Expenses" 
                value={stats.expenses} 
                icon={<ArrowDownRight className="w-5 h-5" />}
                color="rose"
              />
            </div>

            {/* Main Chart Section */}
            <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <LayoutDashboard className="w-5 h-5 text-emerald-600" />
                  Spending Analysis
                </h2>
                <span className="text-sm text-slate-500">{format(new Date(), 'MMMM yyyy')}</span>
              </div>
              
              <div className="h-[300px] w-full">
                {stats.chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                      <Tooltip 
                        cursor={{ fill: '#F1F5F9' }}
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                      />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {stats.chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={['#10B981', '#3B82F6', '#F43F5E', '#F59E0B', '#8B5CF6'][index % 5]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-400">
                    <History className="w-12 h-12 mb-2 opacity-20" />
                    <p>No transactions this month yet.</p>
                  </div>
                )}
              </div>
            </section>

            {/* AI Insights Section */}
            <section className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl overflow-hidden relative">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                <BrainCircuit className="w-32 h-32" />
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-400" />
                    Aurex AI Advisor
                  </h2>
                  <button 
                    onClick={getAiAdvice}
                    disabled={isAiLoading || transactions.length === 0}
                    className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 rounded-full text-sm font-medium transition-colors flex items-center gap-2"
                  >
                    {isAiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BrainCircuit className="w-4 h-4" />}
                    Get Insights
                  </button>
                </div>
                
                <div className="min-h-[100px] bg-white/5 rounded-xl p-4 border border-white/10">
                  {aiInsight ? (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap"
                    >
                      {aiInsight}
                    </motion.div>
                  ) : (
                    <p className="text-slate-500 text-sm italic">
                      Click "Get Insights" to let Aurex analyze your spending habits and provide personalized advice.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Transactions & Add */}
          <div className="lg:col-span-4 space-y-8">
            
            {/* Add Transaction */}
            <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-emerald-600" />
                  Quick Add
                </h2>
              </div>
              <AddTransactionForm uid={user.uid} />
            </section>

            {/* Recent Transactions */}
            <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <History className="w-5 h-5 text-emerald-600" />
                  Recent Activity
                </h2>
              </div>
              
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                <AnimatePresence initial={false}>
                  {transactions.length > 0 ? (
                    transactions.map((tx) => (
                      <div key={tx.id}>
                        <TransactionItem transaction={tx} />
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-slate-400 py-8 text-sm">No transactions yet.</p>
                  )}
                </AnimatePresence>
              </div>
            </section>
          </div>

        </div>
      </main>
    </div>
  );
}

// --- Sub-components ---

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-2xl text-center">
        <div className="w-20 h-20 bg-emerald-600 rounded-3xl flex items-center justify-center text-white mx-auto mb-6 shadow-lg shadow-emerald-200">
          <Wallet className="w-10 h-10" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">Aurex AI</h1>
        <p className="text-slate-500 mb-8">Your intelligent companion for financial freedom.</p>
        
        <button 
          onClick={onLogin}
          className="w-full py-4 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-semibold transition-all flex items-center justify-center gap-3 group"
        >
          <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
          Continue with Google
          <ArrowUpRight className="w-5 h-5 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
        </button>
        
        <p className="mt-8 text-xs text-slate-400">
          Securely managed by Firebase & powered by Gemini AI
        </p>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, color }: { title: string, value: number, icon: React.ReactNode, color: 'emerald' | 'blue' | 'rose' }) {
  const colorClasses = {
    emerald: "bg-emerald-50 text-emerald-600",
    blue: "bg-blue-50 text-blue-600",
    rose: "bg-rose-50 text-rose-600"
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
      <div className="flex items-center gap-3 mb-3">
        <div className={cn("p-2 rounded-lg", colorClasses[color])}>
          {icon}
        </div>
        <span className="text-sm font-medium text-slate-500">{title}</span>
      </div>
      <div className="text-2xl font-bold text-slate-900">
        ${value.toLocaleString(undefined, { minimumFractionDigits: 2 })}
      </div>
    </div>
  );
}

function AddTransactionForm({ uid }: { uid: string }) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'transactions'), {
        uid,
        amount: parseFloat(amount),
        category,
        description,
        type,
        date: new Date().toISOString()
      });
      setAmount('');
      setDescription('');
    } catch (error) {
      console.error("Add Error:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex bg-slate-100 p-1 rounded-xl">
        <button 
          type="button"
          onClick={() => setType('expense')}
          className={cn(
            "flex-1 py-2 rounded-lg text-sm font-medium transition-all",
            type === 'expense' ? "bg-white text-rose-600 shadow-sm" : "text-slate-500"
          )}
        >
          Expense
        </button>
        <button 
          type="button"
          onClick={() => setType('income')}
          className={cn(
            "flex-1 py-2 rounded-lg text-sm font-medium transition-all",
            type === 'income' ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500"
          )}
        >
          Income
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">Amount</label>
        <div className="relative">
          <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input 
            type="number" 
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full pl-9 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">Category</label>
        <select 
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all appearance-none"
        >
          {['Food', 'Rent', 'Salary', 'Entertainment', 'Transport', 'Shopping', 'Health', 'Investment', 'Other'].map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">Description</label>
        <input 
          type="text" 
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What was this for?"
          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all"
        />
      </div>

      <button 
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 text-white rounded-xl font-semibold transition-all flex items-center justify-center gap-2"
      >
        {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <PlusCircle className="w-5 h-5" />}
        Add Transaction
      </button>
    </form>
  );
}

function TransactionItem({ transaction }: { transaction: Transaction }) {
  const handleDelete = async () => {
    if (!transaction.id) return;
    try {
      await deleteDoc(doc(db, 'transactions', transaction.id));
    } catch (error) {
      console.error("Delete Error:", error);
    }
  };

  return (
    <motion.div 
      layout
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="group flex items-center justify-between p-3 hover:bg-slate-50 rounded-xl transition-colors border border-transparent hover:border-slate-100"
    >
      <div className="flex items-center gap-3">
        <div className={cn(
          "w-10 h-10 rounded-full flex items-center justify-center",
          transaction.type === 'income' ? "bg-emerald-100 text-emerald-600" : "bg-rose-100 text-rose-600"
        )}>
          {transaction.type === 'income' ? <ArrowUpRight className="w-5 h-5" /> : <ArrowDownRight className="w-5 h-5" />}
        </div>
        <div>
          <p className="font-semibold text-sm">{transaction.category}</p>
          <p className="text-xs text-slate-400">{transaction.description || 'No description'}</p>
        </div>
      </div>
      
      <div className="flex items-center gap-4">
        <div className="text-right">
          <p className={cn(
            "font-bold text-sm",
            transaction.type === 'income' ? "text-emerald-600" : "text-rose-600"
          )}>
            {transaction.type === 'income' ? '+' : '-'}${transaction.amount.toFixed(2)}
          </p>
          <p className="text-[10px] text-slate-400">{format(parseISO(transaction.date), 'MMM d, h:mm a')}</p>
        </div>
        <button 
          onClick={handleDelete}
          className="p-2 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}
