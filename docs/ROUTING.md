# Routing

The locale is the first path segment. `/` redirects to `/bg`.

| Page | Route |
| --- | --- |
| Home | `/{locale}` |
| Sales catalog | `/{locale}/sales` |
| Sales category | `/{locale}/sales/category/{slug}` |
| Sales machine foundation | `/{locale}/sales/{machineId}` |
| Rental catalog | `/{locale}/rentals` |
| Rental category | `/{locale}/rentals/category/{slug}` |
| Rental specification foundation | `/{locale}/rentals/specifications/{machineId}` |
| Service | `/{locale}/service` |
| Mobile service | `/{locale}/service/mobile` |
| Transport | `/{locale}/transport` |
| Projects | `/{locale}/projects` |
| About | `/{locale}/about` |
| Contacts | `/{locale}/contacts` |
| Reserved legal pages | `/{locale}/legal/privacy`, `/{locale}/legal/terms` |

The `foundation` machine route parameter is a route-shape fixture only; it is not a machine record and is not linked in navigation. Unknown category slugs return not found.
