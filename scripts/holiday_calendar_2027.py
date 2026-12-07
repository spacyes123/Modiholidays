"""Source dates and editorial travel windows. Retrieved 2026-12-01."""
CENTRAL = 'https://cdnbbsr.s3waas.gov.in/s32d2ca7eedf739ef4c3800713ec482e1a/uploads/2026/11/2026112510.pdf'
STATUTE = 'https://www.indiacode.nic.in/bitstream/123456789/19710/1/shops_and_eastablishments.pdf#page=12'
SCHOOL = 'https://panvelcorporation.maharashtra.gov.in/Panvel_Backend/public/assets/uploads/adhiniyam/1750743914_0_compressed3.pdf#page=41'
SOURCES = {
    'statutory': ('Statutory for covered Maharashtra workers', STATUTE),
    'central': ('Central government calendar · check employer', CENTRAL + '#page=4'),
    'restricted': ('Central calendar reference · check local observance', CENTRAL + '#page=5'),
    'ganesh': ('Central calendar reference · check local observance', CENTRAL + '#page=6'),
    'provisional': ('Provisional · moon sighting and employer calendar apply', CENTRAL + '#page=4'),
    'school': ('Indicative school break · check your school', SCHOOL),
}
# Name, source date (or None for a school period), suggested departure and
# return, source classification, and real catalogue package IDs.
WINDOWS = [
    ('Republic Day', '2027-01-26', '2027-01-23', '2027-01-27', 'statutory', (103, 70, 107)),
    ('Shivaji Jayanti', '2027-02-19', '2027-02-17', '2027-02-21', 'restricted', (60, 103, 70)),
    ('Holi', '2027-03-23', '2027-03-20', '2027-03-24', 'central', (111, 107, 103)),
    ('Good Friday', '2027-03-26', '2027-03-24', '2027-03-28', 'central', (103, 111, 100)),
    ('Mahavir Jayanti', '2027-04-19', '2027-04-17', '2027-04-21', 'central', (87, 80, 96)),
    ('Summer school break', None, '2027-05-08', '2027-05-14', 'school', (1, 30, 54)),
    ('Bakri Eid', '2027-05-17', '2027-05-15', '2027-05-19', 'provisional', (87, 80, 96)),
    ('Buddha Purnima', '2027-05-20', '2027-05-19', '2027-05-23', 'central', (87, 80, 96)),
    ('Independence Day', '2027-08-15', '2027-08-13', '2027-08-17', 'statutory', (111, 107, 142)),
    ('Ganesh Chaturthi', '2027-09-04', '2027-09-02', '2027-09-06', 'ganesh', (111, 138, 142)),
    ('Gandhi Jayanti', '2027-10-02', '2027-09-30', '2027-10-04', 'statutory', (70, 111, 101)),
    ('Dussehra', '2027-10-09', '2027-10-07', '2027-10-11', 'central', (70, 80, 107)),
    ('Diwali', '2027-10-29', '2027-10-27', '2027-10-31', 'central', (70, 111, 107)),
    ('Christmas', '2027-12-25', '2027-12-23', '2027-12-27', 'central', (70, 88, 107)),
    ('Christmas–New Year', '2027-12-25', '2027-12-25', '2028-01-02', 'central', (56, 9, 1)),
]
# Curated opening set: a nationally observed long weekend, Good Friday, and Diwali.
# This is an editorial selection, not a popularity or booking claim.
FEATURED = ('Republic Day', 'Good Friday', 'Diwali')
