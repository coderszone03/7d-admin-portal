import { createListenerMiddleware } from '@reduxjs/toolkit'
import { loginSuccess, logout } from './authSlice'
import { endSession, startSession } from './session'

const authListenerMiddleware = createListenerMiddleware()

authListenerMiddleware.startListening({
  actionCreator: loginSuccess,
  effect: async (action) => {
    startSession(JSON.stringify(action.payload))
  },
})

authListenerMiddleware.startListening({
  actionCreator: logout,
  effect: async () => {
    endSession()
  },
})

export default authListenerMiddleware
