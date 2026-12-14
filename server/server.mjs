
import http from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'

const server = http.createServer()
const wss = new WebSocketServer({ server })

let vehicleCount = 0

function broadcastVehicleStatus() {
  const vehicles = [...wss.clients]
    .filter(client => client.readyState === WebSocket.OPEN)
    .map(client => ({
      vehicleId: client.vehicleId,
      status: 'Online',
      lastSeen: client.lastSeen,
      gps: client.gps || null
    }))

  const data = JSON.stringify({
    type: 'VEHICLE_STATUS',
    vehicles
  })

  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data)
    }
  })
}

wss.on('connection', (socket) => {
  vehicleCount++

  socket.vehicleId = `Vehicle ${vehicleCount}`
  socket.lastSeen = new Date().toISOString()
  socket.gps = null

  console.log(`${socket.vehicleId} connected`)

  socket.send(JSON.stringify({
    type: 'CONNECTED',
    vehicleId: socket.vehicleId,
    message: 'SmartV2X AI connected'
  }))

  broadcastVehicleStatus()

  socket.on('message', (rawMessage) => {
    try {
      const data = JSON.parse(rawMessage.toString())
      socket.lastSeen = new Date().toISOString()

      if (data.type === 'GPS_UPDATE') {
        socket.gps = {
          latitude: data.latitude,
          longitude: data.longitude,
          accuracy: data.accuracy,
          speed: data.speed ?? null
        }
      }

      const outgoing = JSON.stringify({
        ...data,
        vehicleId: socket.vehicleId,
        timestamp: socket.lastSeen
      })

      wss.clients.forEach(client => {
        if (
          client !== socket &&
          client.readyState === WebSocket.OPEN
        ) {
          client.send(outgoing)
        }
      })

      broadcastVehicleStatus()
    } catch {
      console.log('Invalid message received')
    }
  })

  socket.on('close', () => {
    console.log(`${socket.vehicleId} disconnected`)
    broadcastVehicleStatus()
  })
})

setInterval(() => {
  broadcastVehicleStatus()
}, 3000)

const PORT = process.env.PORT || 3001

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SmartV2X AI monitoring server running on port ${PORT}`)
})
