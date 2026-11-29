-- Hamburguesas Chan seed. Run after creating a business with this exact name.
-- This is safe to run again; it updates same-name products for the matched business.
with target as (select id from public.businesses where name = 'Hamburguesas Chan' order by created_at limit 1),
seed as (
  select * from jsonb_to_recordset($seed$
[
  {
    "id": "h-sencilla",
    "name": "Hamburguesa Sencilla",
    "category": "Hamburguesas Carne Elegir",
    "price": 45,
    "icon": "🍔",
    "desc": "Carne a elegir, jamón, queso americano, tomate, cebolla, romanita y aderezos.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-sencilla-papas",
    "name": "Hamburguesa Sencilla c/ Papas",
    "category": "Hamburguesas Carne Elegir Paquete",
    "price": 65,
    "icon": "🍟",
    "desc": "Hamburguesa sencilla con carne a elegir + porción de papas a la francesa.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-hawaiana",
    "name": "Hamburguesa Hawaiana",
    "category": "Hamburguesas Carne Elegir",
    "price": 60,
    "icon": "🍍",
    "desc": "Carne a elegir, jamón, queso americano, tocino, piña, tomate, cebolla, romanita y aderezos.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Piña",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Piña",
        "price": 10
      },
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-hawaiana-papas",
    "name": "Hamburguesa Hawaiana c/ Papas",
    "category": "Hamburguesas Carne Elegir Paquete",
    "price": 80,
    "icon": "🍍",
    "desc": "Hamburguesa hawaiana con tocino y piña + papas a la francesa.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Piña",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-doble",
    "name": "Hamburguesa Doble",
    "category": "Hamburguesas Carne Elegir",
    "price": 65,
    "icon": "🍔",
    "desc": "Dos carnes a elegir, jamón, queso americano, tomate, cebolla, romanita y aderezos.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-doble-papas",
    "name": "Hamburguesa Doble c/ Papas",
    "category": "Hamburguesas Carne Elegir Paquete",
    "price": 85,
    "icon": "🍔",
    "desc": "Hamburguesa doble carne + papas a la francesa.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-especial",
    "name": "Hamburguesa Especial",
    "category": "Hamburguesas Carne Elegir",
    "price": 75,
    "icon": "🥓",
    "desc": "Carne a elegir, jamón, queso americano, tocino, salchicha, queso manchego, tomate, cebolla, romanita y aderezos.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Salchicha",
      "Queso Manchego",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-especial-papas",
    "name": "Hamburguesa Especial c/ Papas",
    "category": "Hamburguesas Carne Elegir Paquete",
    "price": 95,
    "icon": "🥓",
    "desc": "Hamburguesa especial con tocino, salchicha y manchego + papas a la francesa.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Salchicha",
      "Queso Manchego",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-super-hawaiana",
    "name": "Hamburguesa Super Hawaiana",
    "category": "Hamburguesas Carne Elegir",
    "price": 85,
    "icon": "👑",
    "desc": "Carne a elegir, jamón, queso americano, tocino, salchicha, queso manchego, piña, tomate, cebolla, romanita y aderezos.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Salchicha",
      "Queso Manchego",
      "Piña",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "h-super-hawaiana-papas",
    "name": "Hamburguesa Super Hawaiana c/ Papas",
    "category": "Hamburguesas Carne Elegir Paquete",
    "price": 105,
    "icon": "👑",
    "desc": "La más completa con piña, tocino, salchicha y manchego + papas a la francesa.",
    "variants": [
      "Pollo",
      "Sirloin",
      "Arrachera"
    ],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Salchicha",
      "Queso Manchego",
      "Piña",
      "Tomate",
      "Cebolla",
      "Romanita",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "id": "hd-chico-sencillo",
    "name": "Hot Dog Chico Sencillo",
    "category": "Hot Dogs",
    "price": 15,
    "icon": "🌭",
    "desc": "Hot dog chico tradicional con aderezos y verdura.",
    "variants": [],
    "ingredients": [
      "Tomate",
      "Cebolla",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "hd-chico-especial",
    "name": "Hot Dog Chico Especial",
    "category": "Hot Dogs",
    "price": 20,
    "icon": "🌭",
    "desc": "Hot dog chico preparado con jamón, queso manchego y tocino.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Manchego",
      "Tocino",
      "Tomate",
      "Cebolla",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "hd-jumbo-sencillo",
    "name": "Hot Dog Jumbo Sencillo",
    "category": "Hot Dogs",
    "price": 20,
    "icon": "🌭",
    "desc": "Salchicha jumbo tradicional con verdura y aderezos.",
    "variants": [],
    "ingredients": [
      "Tomate",
      "Cebolla",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "hd-jumbo-especial",
    "name": "Hot Dog Jumbo Especial",
    "category": "Hot Dogs",
    "price": 25,
    "icon": "🌭",
    "desc": "Hot dog jumbo con jamón, queso manchego y tocino.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Manchego",
      "Tocino",
      "Tomate",
      "Cebolla",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "hd-jumbo-sencillo-asar",
    "name": "Hot Dog Jumbo Sencillo de Asar",
    "category": "Hot Dogs",
    "price": 25,
    "icon": "🔥",
    "desc": "Salchicha jumbo para asar al carbón/plancha.",
    "variants": [],
    "ingredients": [
      "Tomate",
      "Cebolla",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "hd-jumbo-especial-asar",
    "name": "Hot Dog Jumbo Especial de Asar",
    "category": "Hot Dogs",
    "price": 30,
    "icon": "🔥",
    "desc": "Salchicha jumbo de asar con jamón, queso manchego y tocino.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Manchego",
      "Tocino",
      "Tomate",
      "Cebolla",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "paq-1",
    "name": "Paquete #1 (2 Hot Dogs Chicos Esp. c/ Papas)",
    "category": "Hot Dog Paquetes",
    "price": 60,
    "icon": "🥡",
    "desc": "2 Hot dogs chicos especiales (jamón, manchego y tocino) acompañados de papas.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Manchego",
      "Tocino",
      "Cebolla",
      "Tomate",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "paq-1-asar",
    "name": "Paquete #1 Asar (2 Chicos Esp. Salchicha Asar c/ Papas)",
    "category": "Hot Dog Paquetes",
    "price": 65,
    "icon": "🥡",
    "desc": "2 Hot dogs chicos especiales de salchicha de asar con papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Manchego",
      "Tocino",
      "Cebolla",
      "Tomate",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "paq-2",
    "name": "Paquete #2 (1 Hot Dog Jumbo Esp. c/ Papas)",
    "category": "Hot Dog Paquetes",
    "price": 50,
    "icon": "🥡",
    "desc": "1 Hot dog jumbo especial con porción de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Manchego",
      "Tocino",
      "Cebolla",
      "Tomate",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "paq-2-asar",
    "name": "Paquete #2 Asar (1 Jumbo Esp. Salchicha Asar c/ Papas)",
    "category": "Hot Dog Paquetes",
    "price": 55,
    "icon": "🥡",
    "desc": "1 Hot dog jumbo especial de salchicha de asar acompañado de papas.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Manchego",
      "Tocino",
      "Cebolla",
      "Tomate",
      "Aderezos"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      }
    ]
  },
  {
    "id": "marq-bola",
    "name": "Marquesita Queso de Bola o Combinada",
    "category": "Marquesitas",
    "price": 50,
    "icon": "🧇",
    "desc": "Crujiente marquesita yucateca con auténtico queso de bola o combinada.",
    "variants": [
      "Queso de Bola",
      "Combinada"
    ],
    "ingredients": [
      "Queso de Bola"
    ],
    "extras": [
      {
        "name": "Nutella",
        "price": 10
      },
      {
        "name": "Lechera",
        "price": 10
      },
      {
        "name": "Cajeta",
        "price": 10
      },
      {
        "name": "Mermelada",
        "price": 10
      }
    ]
  },
  {
    "id": "marq-americano",
    "name": "Marquesita Queso Americano",
    "category": "Marquesitas",
    "price": 20,
    "icon": "🧇",
    "desc": "Marquesita rellena de queso americano.",
    "variants": [],
    "ingredients": [
      "Queso Americano"
    ],
    "extras": [
      {
        "name": "Nutella",
        "price": 10
      },
      {
        "name": "Lechera",
        "price": 10
      },
      {
        "name": "Cajeta",
        "price": 10
      },
      {
        "name": "Mermelada",
        "price": 10
      }
    ]
  },
  {
    "id": "marq-comb-americano",
    "name": "Marquesita Combinada Queso Americano",
    "category": "Marquesitas",
    "price": 30,
    "icon": "🧇",
    "desc": "Marquesita combinada con queso americano y untable dulce.",
    "variants": [
      "Nutella",
      "Lechera",
      "Cajeta",
      "Mermelada"
    ],
    "ingredients": [
      "Queso Americano"
    ],
    "extras": [
      {
        "name": "Extra Nutella",
        "price": 10
      },
      {
        "name": "Extra Lechera",
        "price": 10
      },
      {
        "name": "Extra Cajeta",
        "price": 10
      },
      {
        "name": "Extra Mermelada",
        "price": 10
      }
    ]
  },
  {
    "id": "churros",
    "name": "Orden de Churros",
    "category": "Churros",
    "price": 40,
    "icon": "🥨",
    "desc": "Churros dorados y crujientes espolvoreados con azúcar y canela.",
    "variants": [],
    "ingredients": [
      "Azúcar y Canela"
    ],
    "extras": [
      {
        "name": "Nutella",
        "price": 10
      },
      {
        "name": "Lechera",
        "price": 10
      },
      {
        "name": "Cajeta",
        "price": 10
      }
    ]
  },
  {
    "id": "tostielotes",
    "name": "Tostielotes",
    "category": "Tostitos",
    "price": 50,
    "icon": "🌽",
    "desc": "Tostitos preparados con elote desgranado, queso, crema y chile.",
    "variants": [],
    "ingredients": [
      "Queso",
      "Crema",
      "Chile",
      "Limón"
    ],
    "extras": []
  },
  {
    "id": "tostitos",
    "name": "Tostitos Preparados",
    "category": "Tostitos",
    "price": 50,
    "icon": "🌶️",
    "desc": "Tostitos preparados con queso, repollo, elote y chile jalapeño.",
    "variants": [],
    "ingredients": [
      "Queso",
      "Repollo",
      "Elote",
      "Chile Jalapeño"
    ],
    "extras": []
  },
  {
    "id": "esq-chico",
    "name": "Esquites Chico",
    "category": "Esquites",
    "price": 15,
    "icon": "🌽",
    "desc": "Vaso chico de esquites preparados al gusto.",
    "variants": [],
    "ingredients": [
      "Mayonesa",
      "Queso",
      "Chile",
      "Limón"
    ],
    "extras": []
  },
  {
    "id": "esq-mediano",
    "name": "Esquites Mediano",
    "category": "Esquites",
    "price": 25,
    "icon": "🌽",
    "desc": "Vaso mediano de esquites preparados.",
    "variants": [],
    "ingredients": [
      "Mayonesa",
      "Queso",
      "Chile",
      "Limón"
    ],
    "extras": []
  },
  {
    "id": "esq-grande",
    "name": "Esquites Grande",
    "category": "Esquites",
    "price": 30,
    "icon": "🌽",
    "desc": "Vaso grande de esquites preparados.",
    "variants": [],
    "ingredients": [
      "Mayonesa",
      "Queso",
      "Chile",
      "Limón"
    ],
    "extras": []
  },
  {
    "id": "esq-jumbo",
    "name": "Esquites Jumbo",
    "category": "Esquites",
    "price": 40,
    "icon": "🌽",
    "desc": "Vaso jumbo de esquites preparados.",
    "variants": [],
    "ingredients": [
      "Mayonesa",
      "Queso",
      "Chile",
      "Limón"
    ],
    "extras": []
  },
  {
    "id": "esq-extra",
    "name": "Esquites Extra",
    "category": "Esquites",
    "price": 50,
    "icon": "🌽",
    "desc": "Vaso tamaño extra grande de esquites preparados.",
    "variants": [],
    "ingredients": [
      "Mayonesa",
      "Queso",
      "Chile",
      "Limón"
    ],
    "extras": []
  },
  {
    "id": "papas-plato",
    "name": "Papas a la Francesa (Plato)",
    "category": "Papas a la francesa",
    "price": 40,
    "icon": "🍟",
    "desc": "Plato de papas a la francesa crujientes.",
    "variants": [],
    "ingredients": [
      "Cátsup",
      "Queso",
      "Aderezos"
    ],
    "extras": []
  },
  {
    "id": "papas-grande",
    "name": "Papas a la Francesa (Vaso Grande)",
    "category": "Papas a la francesa",
    "price": 55,
    "icon": "🍟",
    "desc": "Vaso grande de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Cátsup",
      "Queso",
      "Aderezos"
    ],
    "extras": []
  },
  {
    "id": "papas-jumbo",
    "name": "Papas a la Francesa (Vaso Jumbo)",
    "category": "Papas a la francesa",
    "price": 70,
    "icon": "🍟",
    "desc": "Vaso jumbo súper abundante de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Cátsup",
      "Queso",
      "Aderezos"
    ],
    "extras": []
  },
  {
    "id": "ref-coca-500",
    "name": "Coca-Cola 500ml",
    "category": "Refrescos",
    "price": 25,
    "icon": "🥤",
    "desc": "Refresco Coca-Cola presentación 500ml bien frío.",
    "variants": [],
    "ingredients": [],
    "extras": []
  },
  {
    "id": "ref-coca-135",
    "name": "Coca-Cola 1.35L",
    "category": "Refrescos",
    "price": 40,
    "icon": "🥤",
    "desc": "Botella familiar Coca-Cola 1.35 litros.",
    "variants": [],
    "ingredients": [],
    "extras": []
  },
  {
    "id": "ref-coca-25",
    "name": "Coca-Cola 2.5L",
    "category": "Refrescos",
    "price": 70,
    "icon": "🥤",
    "desc": "Botella grande Coca-Cola 2.5 litros.",
    "variants": [],
    "ingredients": [],
    "extras": []
  },
  {
    "id": "ref-sabor",
    "name": "Refresco de Sabor",
    "category": "Refrescos",
    "price": 30,
    "icon": "🧃",
    "desc": "Refresco de sabores variados bien frío.",
    "variants": [
      "Naranja",
      "Manzana",
      "Toronja",
      "Uva",
      "Fresa"
    ],
    "ingredients": [],
    "extras": []
  },
  {
    "name": "Hamburguesa Sencilla (Carne)",
    "category": "Hamburguesas Clasicas",
    "price": 30,
    "icon": "🍔",
    "desc": "Hamburguesa de carne con jamón y queso americano.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Americano"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Sencilla (Carne) c/ Papas",
    "category": "Hamburguesas Clasica Paquete",
    "price": 50,
    "icon": "🍟",
    "desc": "Hamburguesa sencilla de carne con jamón y queso americano, acompañada de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Americano"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Hawaiana (Carne)",
    "category": "Hamburguesas Clasicas",
    "price": 40,
    "icon": "🍍",
    "desc": "Hamburguesa de carne con jamón, queso americano, tocino y piña.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Piña"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Hawaiana (Carne) c/ Papas",
    "category": "Hamburguesas Clasica Paquete",
    "price": 60,
    "icon": "🍟",
    "desc": "Hamburguesa hawaiana de carne con jamón, queso americano, tocino y piña, acompañada de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Piña"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Doble Carne",
    "category": "Hamburguesas Clasicas",
    "price": 40,
    "icon": "🍔",
    "desc": "Hamburguesa de doble carne con jamón y queso americano.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Americano"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Doble Carne c/ Papas",
    "category": "Hamburguesas Clasica Paquete",
    "price": 60,
    "icon": "🍟",
    "desc": "Hamburguesa de doble carne con jamón y queso americano, acompañada de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Jamón",
      "Queso Americano"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Especial (Carne)",
    "category": "Hamburguesas Clasicas",
    "price": 50,
    "icon": "🥓",
    "desc": "Hamburguesa de carne con salchicha, queso manchego, queso americano, jamón y tocino.",
    "variants": [],
    "ingredients": [
      "Salchicha",
      "Queso Manchego",
      "Queso Americano",
      "Jamón",
      "Tocino"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Especial (Carne) c/ Papas",
    "category": "Hamburguesas Clasica Paquete",
    "price": 70,
    "icon": "🍟",
    "desc": "Hamburguesa especial de carne con salchicha, queso manchego, queso americano, jamón y tocino, acompañada de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Salchicha",
      "Queso Manchego",
      "Queso Americano",
      "Jamón",
      "Tocino"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Super Hawaiana (Carne)",
    "category": "Hamburguesas Clasicas",
    "price": 55,
    "icon": "👑",
    "desc": "Hamburguesa de carne con salchicha, queso manchego, jamón, queso americano, tocino y piña.",
    "variants": [],
    "ingredients": [
      "Salchicha",
      "Queso Manchego",
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Piña"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  },
  {
    "name": "Hamburguesa Super Hawaiana (Carne) c/ Papas",
    "category": "Hamburguesas Clasica Paquete",
    "price": 75,
    "icon": "🍟",
    "desc": "Hamburguesa super hawaiana de carne con salchicha, queso manchego, jamón, queso americano, tocino y piña, acompañada de papas a la francesa.",
    "variants": [],
    "ingredients": [
      "Salchicha",
      "Queso Manchego",
      "Jamón",
      "Queso Americano",
      "Tocino",
      "Piña"
    ],
    "extras": [
      {
        "name": "Extra Queso",
        "price": 3
      },
      {
        "name": "Extra Tocino",
        "price": 3
      },
      {
        "name": "Extra Salchicha de Asar",
        "price": 12
      }
    ]
  }
]
$seed$::jsonb) as x(name text, category text, price numeric, icon text, desc text, variants jsonb, ingredients jsonb, extras jsonb)
)
insert into public.products(business_id,name,category,price,icon,description,variants,ingredients,extras,active)
select target.id,seed.name,seed.category,seed.price,seed.icon,seed.desc,seed.variants,seed.ingredients,seed.extras,true
from target cross join seed
on conflict (business_id,name) do update set category=excluded.category, price=excluded.price, icon=excluded.icon, description=excluded.description, variants=excluded.variants, ingredients=excluded.ingredients, extras=excluded.extras, active=true, updated_at=now();
