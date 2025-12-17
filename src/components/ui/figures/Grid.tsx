'use client';

export function Grid() {
    return (
        <div className="fixed inset-0 z-[-2] pointer-events-none [mask-image:linear-gradient(to_bottom,transparent,black)]">
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:40px_40px] [transform:perspective(500px)_rotateX(60deg)_scale(3)] opacity-20 animate-grid-flow origin-top"></div>
        </div>
    );
}
