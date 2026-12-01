export const SAMPLE_LIBRARY_XML = `<?xml version="1.0" encoding="UTF-8"?>
<library>
  <item id="1">
    <title>A Wild Sheep Chase</title>
    <author>Haruki Murakami</author>
    <year>1982</year>
  </item>
  <item id="2">
    <title>The Trial</title>
    <author>Franz Kafka</author>
    <year>1925</year>
  </item>
  <item id="3">
    <title>Mrs. Dalloway</title>
    <author>Virginia Woolf</author>
    <year>1925</year>
  </item>
</library>`;

export const SAMPLE_NAMESPACED_XML = `<?xml version="1.0" encoding="UTF-8"?>
<library xmlns="http://example.com/library">
  <item id="1">
    <title>A Wild Sheep Chase</title>
    <author>Haruki Murakami</author>
  </item>
  <item id="2">
    <title>The Trial</title>
    <author>Franz Kafka</author>
  </item>
</library>`;

export const TEST_QUERIES_TXT = `//item
//item/@id
//item/text()
count(//item)
//title
count(//item/@id)
true(count(//item) &gt; 0)`;