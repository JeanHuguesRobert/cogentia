/** Registry tool declarations, independent of runtime composition. */
export const REGISTRY_TOOLS = [
  {
    name: "cogentia_registries_list",
    description: "List distributed Corpus registries discovered from source-local *.registry.yaml descriptors. Optional facet/value filters provide multidimensional views. Read-only.",
    inputSchema: {
      type: "object",
      properties: {
        facet: { type: "string", description: "Facet name, e.g. authority, topology, visibility, function, substrate." },
        value: { type: "string", description: "Facet value to match." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_registries_check",
    _meta: { "cogentia/catalogueRole": "operator" },
    description: "Validate the distributed Registry Graph: schema errors, duplicate registry ids, relation warnings. Read-only.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_registry_show",
    description: "Return one registry descriptor by stable registry id, including authority, topology, record kinds, facets and declared relations. Read-only.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", minLength: 1 } },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_registry_related",
    description: "Return typed incoming/outgoing Registry Graph relations for one registry id. Read-only.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", minLength: 1 },
        direction: { type: "string", enum: ["in", "out", "both"] },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_jhn_interactions_list",
    description: "List Agent JHN Interaction Cases from the Packet-Backed SQL desk projection (interaction_cases_desk, Inseme #77). Read-only. Requires local JHN service-role credentials via the Inseme query script. Does not grant mandate.",
    inputSchema: {
      type: "object",
      properties: {
        open_only: { type: "boolean", description: "If true, return only is_open cases." },
        limit: { type: "integer", minimum: 1, maximum: 200 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_jhn_interactions_get",
    description: "Get one Agent JHN Interaction Case by packet_id from the SQL desk projection (Inseme #77). Read-only. Includes desk columns and retained packet jsonb. Does not grant mandate.",
    inputSchema: {
      type: "object",
      properties: {
        packet_id: { type: "string", minLength: 1 },
      },
      required: ["packet_id"],
      additionalProperties: false,
    },
  },
];
