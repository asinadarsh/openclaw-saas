import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-gray-900 text-white">
      <div className="text-center">
        <h1 className="text-5xl font-bold mb-4">Welcome to OpenClaw SaaS</h1>
        <p className="text-xl text-gray-400 mb-8">Your own private OpenClaw instance, ready in under a minute.</p>
        <Link href="/dashboard" className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-lg text-lg transition-colors">
          Get Started
        </Link>
      </div>
    </main>
  );
}
