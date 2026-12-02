import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { DollarSign, CheckCircle, XCircle } from 'lucide-react';

interface PaymentData {
  id: string;
  user_name: string;
  amount: number;
  paid: boolean;
  created_at: string;
}

interface PaymentsProps {
  isAdmin: boolean;
}

export default function Payments({ isAdmin }: PaymentsProps) {
  const [payments, setPayments] = useState<PaymentData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadPayments();
  }, []);

  const loadPayments = async () => {
    setLoading(true);
    try {
      const [paymentsRes, usersRes, picksRes] = await Promise.all([
        supabase.from('payments').select('*').order('created_at'),
        supabase.from('users').select('display_name'),
        supabase.from('picks').select('user_name'),
      ]);

      if (paymentsRes.error) throw paymentsRes.error;

      let allPayments: PaymentData[] = paymentsRes.data || [];

      // Collect all real player names from both users and picks
      const playerNames = new Set<string>();
      (usersRes.data || []).forEach((u) => {
        if (u.display_name && !u.display_name.endsWith('_AUTH')) {
          playerNames.add(u.display_name.trim());
        }
      });
      (picksRes.data || []).forEach((p) => {
        if (p.user_name && !p.user_name.endsWith('_AUTH')) {
          playerNames.add(p.user_name.trim());
        }
      });

      // Find any player missing from the payments table
      const existingLower = new Set(allPayments.map((p) => p.user_name.trim().toLowerCase()));
      const missingNames = Array.from(playerNames).filter(
        (name) => !existingLower.has(name.toLowerCase())
      );

      // Auto-register missing players as Unpaid (paid: false)
      if (missingNames.length > 0) {
        const newRows = missingNames.map((name) => ({
          user_name: name,
          amount: 5.0,
          paid: false,
        }));

        const { data: insertedRows, error: insertError } = await supabase
          .from('payments')
          .insert(newRows)
          .select();

        if (!insertError && insertedRows) {
          allPayments = [...allPayments, ...insertedRows];
        }
      }

      // Deduplicate by lowercase user_name just in case
      const seen = new Set<string>();
      const uniquePayments = allPayments.filter((p) => {
        const key = p.user_name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      setPayments(uniquePayments);
    } catch (error) {
      console.error('Error loading payments:', error);
    } finally {
      setLoading(false);
    }
  };

  const togglePayment = async (paymentId: string, currentStatus: boolean) => {
    if (!isAdmin) return;

    try {
      const { error } = await supabase
        .from('payments')
        .update({ paid: !currentStatus })
        .eq('id', paymentId);

      if (error) throw error;

      setPayments(
        payments.map((p) =>
          p.id === paymentId ? { ...p, paid: !currentStatus } : p
        )
      );
    } catch (error) {
      console.error('Error updating payment:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-96">
        <div className="text-gray-600 font-semibold">Loading payments...</div>
      </div>
    );
  }

  const paidCount = payments.filter((p) => p.paid).length;
  const unpaidCount = payments.filter((p) => !p.paid).length;
  const totalCollected = payments
    .filter((p) => p.paid)
    .reduce((sum, p) => sum + Number(p.amount || 5), 0);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-white mb-4">Payment Tracking</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-green-50 border-2 border-green-300 rounded-lg p-4 text-center">
            <div className="text-sm text-green-700 font-medium mb-1">Paid</div>
            <div className="text-3xl font-bold text-green-900">{paidCount}</div>
          </div>

          <div className="bg-red-50 border-2 border-red-300 rounded-lg p-4 text-center">
            <div className="text-sm text-red-700 font-medium mb-1">Unpaid</div>
            <div className="text-3xl font-bold text-red-900">{unpaidCount}</div>
          </div>

          <div className="bg-blue-50 border-2 border-blue-300 rounded-lg p-4 text-center">
            <DollarSign className="w-6 h-6 text-blue-700 mx-auto mb-1" />
            <div className="text-sm text-blue-700 font-medium mb-1">Collected</div>
            <div className="text-3xl font-bold text-blue-900">${totalCollected.toFixed(2)}</div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-lg overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-100 border-b-2 border-gray-300">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-bold text-gray-700">Player</th>
              <th className="px-4 py-3 text-center text-sm font-bold text-gray-700">Amount</th>
              <th className="px-4 py-3 text-center text-sm font-bold text-gray-700">Status</th>
              {isAdmin && (
                <th className="px-4 py-3 text-center text-sm font-bold text-gray-700">Action</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {payments.map((payment, index) => (
              <tr key={payment.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                <td className="px-4 py-3 font-semibold text-gray-900">
                  {payment.user_name}
                </td>
                <td className="px-4 py-3 text-center font-semibold text-gray-900">
                  ${Number(payment.amount || 5).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-center">
                  {payment.paid ? (
                    <span className="inline-flex items-center gap-1 bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-semibold">
                      <CheckCircle className="w-4 h-4" />
                      Paid
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 bg-red-100 text-red-800 px-3 py-1 rounded-full text-sm font-semibold">
                      <XCircle className="w-4 h-4" />
                      Unpaid
                    </span>
                  )}
                </td>
                {isAdmin && (
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => togglePayment(payment.id, payment.paid)}
                      className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors cursor-pointer ${
                        payment.paid
                          ? 'bg-red-100 hover:bg-red-200 text-red-800'
                          : 'bg-green-100 hover:bg-green-200 text-green-800'
                      }`}
                    >
                      {payment.paid ? 'Mark Unpaid' : 'Mark Paid'}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {payments.length === 0 && (
        <div className="text-center py-12 text-gray-400">No payment records yet.</div>
      )}
    </div>
  );
}
