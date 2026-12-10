import { mutation, query } from "./_generated/server"
import { v } from "convex/values"
import { accessRole } from "./trips"

/**
 * Calendar sync (TripIt-style): the owner can mint a secret calendar token and
 * subscribe to /api/calendar/<token>.ics in Google/Apple/Outlook Calendar. The
 * token is the feed's password — rotating it kills every old subscriber URL
 * without touching the trip. Disabling clears it so stale links stop working.
 */

function makeToken(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 24)
}

/**
 * Resolves a private feed link and returns only the trip data its calendar
 * needs. The token is the credential for every part of this query.
 */
export const feedByToken = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const trip = await ctx.db
      .query("trips")
      .withIndex("by_calendar_token", q => q.eq("calendarToken", token))
      .unique()
    if (!trip || trip.calendarToken !== token) return null

    const [stops, bookings] = await Promise.all([
      ctx.db.query("tripStops").withIndex("by_trip", q => q.eq("tripId", trip._id)).collect(),
      ctx.db.query("bookings").withIndex("by_trip", q => q.eq("tripId", trip._id)).collect(),
    ])
    const stopById = new Map(stops.map(stop => [stop._id, stop] as const))

    return {
      trip: {
        _id: trip._id,
        name: trip.name,
        destination: trip.destination,
        origin: trip.origin,
        startDate: trip.startDate,
        endDate: trip.endDate,
      },
      stops: stops.sort((a, b) => a.day - b.day || a.order - b.order),
      bookings: bookings.map(booking => {
        const stop = booking.stopId ? stopById.get(booking.stopId) : undefined
        return {
          _id: booking._id,
          stopId: booking.stopId,
          type: booking.type,
          name: stop?.name,
          place: stop?.place,
          amount: booking.amount,
          status: booking.status,
          reference: booking.reference,
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
        }
      }),
    }
  },
})

/** Owner or editor: returns the trip's calendar token, creating one on demand. */
export const enableCalendarSync = mutation({
  args: { tripId: v.id("trips") },
  handler: async (ctx, { tripId }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Sign in required")
    const trip = await ctx.db.get(tripId)
    if (!trip) throw new Error("Trip not found")
    const role = await accessRole(ctx, tripId, identity.subject)
    if (!role || role === "viewer") throw new Error("Trip not found")
    if (trip.calendarToken) return { token: trip.calendarToken }
    const token = makeToken()
    await ctx.db.patch(tripId, { calendarToken: token })
    return { token }
  },
})

/** Owner or editor: rotates the token — every previously shared feed URL dies. */
export const rotateCalendarToken = mutation({
  args: { tripId: v.id("trips") },
  handler: async (ctx, { tripId }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Sign in required")
    const trip = await ctx.db.get(tripId)
    if (!trip) throw new Error("Trip not found")
    const role = await accessRole(ctx, tripId, identity.subject)
    if (!role || role === "viewer") throw new Error("Trip not found")
    const token = makeToken()
    await ctx.db.patch(tripId, { calendarToken: token })
    return { token }
  },
})

/** Owner or editor: disables the feed — subscribed URLs immediately 404. */
export const disableCalendarSync = mutation({
  args: { tripId: v.id("trips") },
  handler: async (ctx, { tripId }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error("Sign in required")
    const trip = await ctx.db.get(tripId)
    if (!trip) throw new Error("Trip not found")
    const role = await accessRole(ctx, tripId, identity.subject)
    if (!role || role === "viewer") throw new Error("Trip not found")
    await ctx.db.patch(tripId, { calendarToken: undefined })
    return { disabled: true }
  },
})
