# OneCommerce

OneCommerce helps merchants review incoming orders and track inventory, customers, payments and expenses. The dashboard and message receiver are deployed separately. The dashboard is private. The receiver validates signed webhook deliveries.

## Source transfer status

The source transfer is pending. This repository currently records the saved Sites revisions and excludes local credentials and runtime data. It cannot be built from this checkout yet.

| Component | Sites version | Source commit |
| --- | ---: | --- |
| Merchant dashboard | 5 | `32c67d06fe1028772c54bd1fcf238afd7d5d1b56` |
| WhatsApp receiver and test callback | 2 | `dcc85129e88434727da049c651a7f825bd113945` |

## Recovery references

Use the Sites source repositories for the commits above. The SHA-256 checksums below identify the corresponding deployment archives, which contain the built workers and migrations.

- Dashboard project `appgprj_6b22d3418aa8819196e0b28c9dd694ba`
  - Archive `sha256:410191aef91fcf6c78cc260dd5d93aab235f4483190a0edb203d53088e52dbd3`
- Receiver project `appgprj_6b22dad1201481919b0da401fcfe3fcb`
  - Archive `sha256:502111ed22d6a94225e675cd27f4e4017165d76a652c585458a1974da8e978bc`

Keep app secrets, access tokens, customer messages and local databases outside version control.
