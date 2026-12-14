
import { useState, useRef, useEffect } from 'react'
import './App.css'

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000
  const rad = v => v * Math.PI / 180

  const dLat = rad(lat2 - lat1)
  const dLon = rad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) *
    Math.cos(rad(lat2)) *
    Math.sin(dLon / 2) ** 2

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function App() {
  const socketRef = useRef(null)
  const watchIdRef = useRef(null)

  const [gps, setGps] = useState('Waiting')
  const [location, setLocation] = useState(null)
  const [v2v, setV2v] = useState('Offline')
  const [vehicleId, setVehicleId] = useState('Not assigned')
  const [message, setMessage] = useState('')
  const [received, setReceived] = useState('No messages received')
  const [vehicles, setVehicles] = useState([])
  const [lastUpdate, setLastUpdate] = useState(null)

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current)
      }
      socketRef.current?.close()
    }
  }, [])

  function sendGPS(position) {
    const ws = socketRef.current

    if (!ws || ws.readyState !== WebSocket.OPEN) return

    ws.send(JSON.stringify({
      type: 'GPS_UPDATE',
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
      speed: position.speed
    }))
  }

  function connectV2V() {
    if (
      socketRef.current &&
      (socketRef.current.readyState === WebSocket.OPEN ||
       socketRef.current.readyState === WebSocket.CONNECTING)
    ) return

    setV2v('Connecting...')

    const ws = new WebSocket('wss://smartv2x-ai.onrender.com')
    socketRef.current = ws

    ws.onopen = () => setV2v('Connected')

    ws.onmessage = event => {
      try {
        const data = JSON.parse(event.data)

        if (data.type === 'CONNECTED') {
          setVehicleId(data.vehicleId)
          setReceived(data.message)
        }

        if (data.type === 'VEHICLE_MESSAGE') {
          setReceived(`${data.vehicleId}: ${data.message}`)
        }

        if (data.type === 'VEHICLE_STATUS') {
          setVehicles(data.vehicles)
          setLastUpdate(new Date())
        }
      } catch {
        setReceived('Invalid server message')
      }
    }

    ws.onerror = () => setV2v('Connection error')

    ws.onclose = () => {
      if (socketRef.current === ws) {
        socketRef.current = null
        setV2v('Offline')
        setVehicleId('Not assigned')
      }
    }
  }

  function startGPS() {
    if (!navigator.geolocation) {
      setGps('GPS not supported')
      return
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
    }

    setGps('Searching...')

    watchIdRef.current = navigator.geolocation.watchPosition(
      position => {
        const current = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy),
          speed: position.coords.speed
        }

        setLocation(current)
        setGps('Connected')
        sendGPS(current)
      },
      error => {
        console.error(error)
        setGps('GPS unavailable')
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    )
  }

  function sendMessage() {
    const ws = socketRef.current

    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setReceived('Connect to server first')
      return
    }

    if (!message.trim()) return

    ws.send(JSON.stringify({
      type: 'VEHICLE_MESSAGE',
      message: message.trim()
    }))

    setMessage('')
  }

  const otherVehicles = vehicles.filter(
    vehicle => vehicle.vehicleId !== vehicleId
  )

  const primaryOther = otherVehicles.find(vehicle => vehicle.gps)

  const distance = location && primaryOther?.gps
    ? calculateDistance(
        location.latitude,
        location.longitude,
        primaryOther.gps.latitude,
        primaryOther.gps.longitude
      )
    : null

  // Prototype proximity warning
  const warning = distance === null
    ? {
        level: 'Waiting',
        color: '#64748b',
        message: 'Waiting for both vehicles GPS'
      }
    : distance <= 10
    ? {
        level: 'DANGER',
        color: '#dc2626',
        message: 'Vehicles are very close. Check surroundings!'
      }
    : distance <= 30
    ? {
        level: 'CAUTION',
        color: '#d97706',
        message: 'Another vehicle is nearby. Stay alert!'
      }
    : {
        level: 'SAFE',
        color: '#16a34a',
        message: 'No close vehicle detected.'
      }

  function formatSpeed(speed) {
    if (speed === null || speed === undefined || speed < 0) {
      return 'Unavailable'
    }

    return `${(speed * 3.6).toFixed(1)} km/h`
  }

  return (
    <div className="app">
      <header className="header">
        <h2>🚗 SmartV2X AI</h2>
        <span>LIVE VEHICLE MONITORING</span>
      </header>

      <main>
        <h1>Live Vehicle Monitoring</h1>
        <p>Real-time vehicle communication and status dashboard</p>

        <section className="stats">
          <div className="card">
            <h3>My Vehicle</h3>
            <h2>{vehicleId}</h2>
          </div>

          <div className="card">
            <h3>V2V Connection</h3>
            <h2>{v2v}</h2>
          </div>

          <div className="card">
            <h3>GPS Status</h3>
            <h2>{gps}</h2>
          </div>

          <div className="card">
            <h3>Online Vehicles</h3>
            <h2>{vehicles.length}</h2>
          </div>
        </section>

        <section className="card">
          <h3>🚨 Vehicle Collision Warning</h3>

          <h2 style={{ color: warning.color }}>
            {warning.level}
          </h2>

          <p>{warning.message}</p>

          {distance !== null && (
            <p>Vehicle distance: {distance.toFixed(1)} metres</p>
          )}

          <p>
            Warning type: GPS-based proximity alert prototype
          </p>
        </section>

        <section className="card">
          <h3>My Vehicle GPS</h3>

          {location ? (
            <>
              <p>Latitude: {location.latitude.toFixed(6)}</p>
              <p>Longitude: {location.longitude.toFixed(6)}</p>
              <p>Accuracy: ±{location.accuracy} metres</p>
              <p>Speed: {formatSpeed(location.speed)}</p>
            </>
          ) : (
            <p>Waiting for GPS...</p>
          )}

          <button onClick={startGPS}>Start GPS Monitoring</button>
        </section>

        <section className="card">
          <h3>V2V Communication</h3>
          <p>Connection: {v2v}</p>

          <button onClick={connectV2V}>Connect V2V Server</button>

          <h3>Send Vehicle Message</h3>

          <input
            value={message}
            onChange={event => setMessage(event.target.value)}
            placeholder="Enter warning or message"
          />

          <br /><br />

          <button onClick={sendMessage}>Send Message</button>

          <h3>Latest Received Message</h3>
          <p>{received}</p>
        </section>

        <section className="card">
          <h3>Live Connected Vehicles</h3>

          <p>
            Last server update:{' '}
            {lastUpdate
              ? lastUpdate.toLocaleTimeString()
              : 'Waiting...'}
          </p>

          {vehicles.length === 0 ? (
            <p>No vehicles connected.</p>
          ) : (
            vehicles.map(vehicle => (
              <div className="card" key={vehicle.vehicleId}>
                <h3>{vehicle.vehicleId}</h3>
                <p>Status: Online</p>
                <p>GPS: {vehicle.gps ? 'Available' : 'Unavailable'}</p>

                {vehicle.gps && (
                  <>
                    <p>Latitude: {vehicle.gps.latitude.toFixed(6)}</p>
                    <p>Longitude: {vehicle.gps.longitude.toFixed(6)}</p>
                    <p>Speed: {formatSpeed(vehicle.gps.speed)}</p>
                    <p>Accuracy: ±{vehicle.gps.accuracy} metres</p>
                  </>
                )}

                <p>
                  Last communication:{' '}
                  {new Date(vehicle.lastSeen).toLocaleTimeString()}
                </p>
              </div>
            ))
          )}
        </section>

        <section className="card">
          <h3>Vehicle Distance Monitoring</h3>

          {distance !== null ? (
            <>
              <h2>{distance.toFixed(1)} metres</h2>
              <p>
                Straight-line GPS distance to {primaryOther.vehicleId}
              </p>
            </>
          ) : (
            <p>
              Waiting for both vehicles to share GPS coordinates.
            </p>
          )}
        </section>

        <section className="card">
          <h3>System Information</h3>
          <p>Monitoring: WebSocket vehicle status</p>
          <p>Update interval: 3 seconds</p>
          <p>Safety status: Prototype simulation only</p>
        </section>
      </main>
    </div>
  )
}

export default App
