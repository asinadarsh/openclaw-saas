'use client';

import { useState } from 'react';

type InstanceStatus = 'NOT_CREATED' | 'PROVISIONING' | 'RUNNING' | 'ERROR';

interface InstanceDetails {
  userId: string;
  containerId: string;
  url: string;
  status: string;
}

export default function DashboardPage() {
  const [status, setStatus] = useState<InstanceStatus>('NOT_CREATED');
  const [instance, setInstance] = useState<InstanceDetails | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreateInstance = async () => {
    setStatus('PROVISIONING');
    setError(null);

    try {
      // In a real app, the userId would come from the logged-in user's session.
      const userId = 'test-user'; // Hardcoded for now
      const response = await fetch('http://localhost:3000/instances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to provision instance');
      }

      const newInstance = await response.json();
      setInstance(newInstance);
      setStatus('RUNNING');
    } catch (err: any) {
      setStatus('ERROR');
      setError(err.message);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-gray-900 text-white">
      <div className="w-full max-w-2xl text-center">
        <h1 className="text-4xl font-bold mb-8">Your OpenClaw Instance</h1>

        <div className="bg-gray-800 p-8 rounded-lg shadow-lg">
          {status === 'NOT_CREATED' && (
            <div>
              <p className="text-gray-400 mb-6">You do not have an active instance. Create one to get started.</p>
              <button
                onClick={handleCreateInstance}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-lg text-lg transition-colors w-full"
              >
                Create My Instance
              </button>
            </div>
          )}

          {status === 'PROVISIONING' && (
            <div className="text-center">
              <p className="text-lg text-yellow-400">Provisioning your instance...</p>
              <p className="text-gray-400 mt-2">This may take up to a minute. Please wait.</p>
            </div>
          )}

          {status === 'RUNNING' && instance && (
            <div>
              <p className="text-lg text-green-400 mb-4">Your instance is running!</p>
              <div className="bg-gray-700 p-4 rounded-md">
                <p className="text-gray-300">Your instance URL:</p>
                <a href={instance.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline break-all">
                  {instance.url}
                </a>
              </div>
            </div>
          )}

          {status === 'ERROR' && (
            <div>
              <p className="text-lg text-red-400 mb-4">An error occurred.</p>
              <p className="bg-red-900 p-4 rounded-md text-red-200">{error}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
