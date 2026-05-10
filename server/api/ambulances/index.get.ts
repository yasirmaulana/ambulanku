import type { ServiceType } from "~~/app/types/domain"
import { listAvailableAmbulances } from "../../utils/repositories"

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const requestedServiceType = query.serviceType
  const serviceType =
    requestedServiceType === "darurat" ||
    requestedServiceType === "terjadwal" ||
    requestedServiceType === "jenazah"
      ? (requestedServiceType as ServiceType)
      : undefined

  return listAvailableAmbulances(serviceType)
})
