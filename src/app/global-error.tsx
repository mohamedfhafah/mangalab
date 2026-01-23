'use client';

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return (
        <html>
            <body>
                <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 text-white px-4 text-center font-sans">
                    <div className="max-w-md space-y-6">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-900/20">
                            <span className="text-3xl">🛑</span>
                        </div>

                        <h2 className="text-2xl font-bold tracking-tight">
                            Critical System Error
                        </h2>

                        <p className="text-sm text-gray-400">
                            The application encountered a critical error and cannot recover automatically.
                        </p>

                        <div className="text-xs text-gray-500 font-mono bg-zinc-900 p-2 rounded overflow-auto max-w-full">
                            {error.message || 'Unknown Error'}
                        </div>

                        <button
                            onClick={() => reset()}
                            className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
                        >
                            Reload Application
                        </button>
                    </div>
                </div>
            </body>
        </html>
    );
}
