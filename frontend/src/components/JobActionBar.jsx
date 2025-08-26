import React from 'react';
import { Link } from 'react-router-dom';

export default function JobActionBar({ jobId }) {
  if (!jobId) return null;

  return (
    <div style={{ display: 'flex', gap: '1rem', margin: '1rem 0' }}>
      <Link to={`/perfect_match?job_id=${jobId}`}>
        <button className="btn">Perfect Match</button>
      </Link>
      <Link to={`/reference?job_id=${jobId}`}>
        <button className="btn">Reference</button>
      </Link>
      <Link to={`/epitope?job_id=${jobId}`}>
        <button className="btn">Epitope</button>
      </Link>
      <Link to={`/query?job_id=${jobId}`}>
        <button className="btn">Query</button>
      </Link>
    </div>
  );
}
