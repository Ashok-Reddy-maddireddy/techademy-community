'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <main><h1>Something went wrong</h1><p>Please try again. Contact the community administrator if this continues.</p><button onClick={reset}>Try again</button></main>}
