import { Noto_Sans_Devanagari } from 'next/font/google';
import PageHeader from '../components/PageHeader';
import OrdersApp from './components/OrdersApp';

// A clear, heavy Devanagari face so Hindi names stay readable on a printed sheet.
const hindi = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['500', '700'],
  display: 'swap',
});

export default function OrdersPage() {
  return (
    <div className={hindi.className}>
      <div className="print:hidden">
        <PageHeader
          title="Daily orders"
          description="Enter the day's orders, print the packing sheet in Hindi for the packing team, and send the file to the Tally person."
        />
      </div>
      <OrdersApp />
    </div>
  );
}
