export function CardSkeleton() {
  return <div className="sk-card" aria-hidden><div className="sk sk-img" /><div className="sk sk-t" /><div className="sk sk-p" /></div>;
}

export function ListingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando produtos">
      <div className="cat-head"><div className="sk" style={{ width: 220, height: 34, margin: '0 auto 10px' }} /><div className="sk" style={{ width: 300, height: 14, margin: '0 auto' }} /></div>
      <div className="container">
        <div className="cat-bar"><div className="sk" style={{ width: 160, height: 16 }} /><div className="sk" style={{ width: 255, height: 43 }} /></div>
        <div className="cat-body">
          <div className="filters">{[0, 1, 2, 3, 4].map(i => <div key={i} className="sk" style={{ width: '80%', height: 14, marginBottom: 18 }} />)}</div>
          <div className="pgrid">{Array.from({ length: 8 }, (_, i) => <CardSkeleton key={i} />)}</div>
        </div>
      </div>
    </div>
  );
}

export function ProductSkeleton() {
  return (
    <div className="pdp" aria-busy="true" aria-label="Carregando produto">
      <div className="thumbs">{[0, 1, 2, 3].map(i => <div key={i} className="sk" style={{ width: 96, height: 128, flex: '0 0 128px' }} />)}</div>
      <div className="gal"><div className="sk" style={{ aspectRatio: '3/4', width: '100%', borderRadius: 20 }} /></div>
      <div className="pi">
        <div className="sk" style={{ width: '70%', height: 14, marginBottom: 22 }} />
        <div className="sk" style={{ width: '90%', height: 30, marginBottom: 10 }} />
        <div className="sk" style={{ width: '60%', height: 30, marginBottom: 30 }} />
        <div className="sk" style={{ width: 140, height: 30, marginBottom: 30 }} />
        <div className="sk" style={{ width: '100%', height: 44, borderRadius: 40 }} />
      </div>
    </div>
  );
}
