import React from 'react'
import ReactDOM from 'react-dom/client'
import IPAddressManager from './IPAddressManager.jsx'
import './index.css'

const statusSlug = location.hash.match(/^#status\/([a-f0-9-]{36})$/)?.[1]
const PublicStatus = React.lazy(()=>import('./modals/Monitoring').then(m=>({default:m.PublicStatus})))
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {statusSlug?<React.Suspense fallback="Loading…"><PublicStatus slug={statusSlug}/></React.Suspense>:<IPAddressManager />}
  </React.StrictMode>,
)
import './dashboard.css'
import './domains.css'
